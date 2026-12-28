/**
 * Three small jobs for FluxDrop: keeping files for a day (files.ts), notes that several people
 * edit at once (notes.ts), and introducing two browsers that want to talk directly (this file).
 *
 * Introduces two browsers to each other by a six-digit code, then forgets them.
 *
 * It passes on exactly one message each way: the connection details the browsers need to
 * reach each other directly. Nothing about them is written down.
 *
 *   /host        opens a room and gets a code
 *   /join/123456 enters it. The first to do so uses the code up.
 */
import { DurableObject } from "cloudflare:workers";
import { files, type Shelf } from "./files";
import { note, type Note } from "./notes";

export { Shelf } from "./files";
export { Note } from "./notes";

export interface Env {
  SHELF: DurableObjectNamespace<Shelf>;
  NOTES: DurableObjectNamespace<Note>;
  FILES: R2Bucket;
  /** Most bytes to hold at once, for everyone together. */
  MAX_STORED: string;
  ROOMS: DurableObjectNamespace<Room>;
  HOSTS: RateLimit;
  GUESSES: RateLimit;
  ALLOWED_ORIGINS: string;
}
type Role = "host" | "guest";

const WAIT = 5 * 60_000;
const FINISH = 30_000;
const MAX_SIGNAL = 1200;
/** Close codes the site turns into plain messages. */
const NOT_FOUND = 4404, EXPIRED = 4408, LEFT = 4410, DONE = 4200, BAD = 4400, SLOW_DOWN = 4429, FULL = 4503;

/** Browsers hide HTTP errors on WebSockets, so refusals are sent as a close code. */
function refuse(code: number): Response {
  const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
  server.accept();
  server.close(code);
  return new Response(null, { status: 101, webSocket: client });
}

/** One home or phone usually owns a whole /64 of IPv6 addresses, so those count as one. */
function visitor(request: Request): string {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.split("::");
  const groups = head.split(":").filter(Boolean);
  if (tail !== undefined) while (groups.length < 4) groups.push("0");
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":");
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/") return new Response("FluxDrop introducer\n");
    const origin = request.headers.get("Origin") ?? "";
    if (!env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).includes(origin)) return new Response("This site isn't allowed.\n", { status: 403 });
    if (request.headers.get("Upgrade") !== "websocket") {
      const cors = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE", "Access-Control-Allow-Headers": "Content-Type, X-Upload, X-Token", "Access-Control-Max-Age": "86400" } });
      const res = await files(request, env, pathname.slice(1).split("/"), visitor(request));
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
      return out;
    }

    if (pathname.startsWith("/note/")) return note(request, env, pathname.slice(1).split("/"), visitor(request), refuse);
    if (pathname === "/host") {
      if (!(await env.HOSTS.limit({ key: visitor(request) })).success) return refuse(SLOW_DOWN);
      for (let i = 0; i < 6; i++) {
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
        const res = await env.ROOMS.getByName(code).fetch(new Request(`https://room/host/${code}`, request));
        if (res.status === 101) return res;
      }
      return refuse(FULL);
    }
    const code = /^\/join\/(\d{6})$/.exec(pathname)?.[1];
    if (!code) return new Response("Not found\n", { status: 404 });
    if (!(await env.GUESSES.limit({ key: visitor(request) })).success) return refuse(SLOW_DOWN);
    const res = await env.ROOMS.getByName(code).fetch(new Request(`https://room/join/${code}`, request));
    return res.status === 101 ? res : refuse(NOT_FOUND);
  },
} satisfies ExportedHandler<Env>;

export class Room extends DurableObject<Env> {
  private get(role: Role) { return this.ctx.getWebSockets(role).find((w) => w.readyState === WebSocket.OPEN); }

  async fetch(request: Request): Promise<Response> {
    const [, action, code] = new URL(request.url).pathname.split("/");
    const host = this.get("host");
    // A room takes one host and one guest, ever. A second guest is told the code doesn't exist.
    if (action === "host" ? this.ctx.getWebSockets().length > 0 : !host || this.ctx.getWebSockets("guest").length > 0) return new Response(null, { status: 409 });

    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    const role: Role = action === "host" ? "host" : "guest";
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ sent: false });
    if (role === "host") {
      server.send(JSON.stringify({ t: "code", code, seconds: WAIT / 1000 }));
      await this.ctx.storage.setAlarm(Date.now() + WAIT);
    } else {
      server.send(JSON.stringify({ t: "joined" }));
      host!.send(JSON.stringify({ t: "joined" }));
      await this.ctx.storage.setAlarm(Date.now() + FINISH);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const role = this.ctx.getTags(ws)[0] as Role;
    const other = this.get(role === "host" ? "guest" : "host");
    const { sent } = ws.deserializeAttachment() as { sent: boolean };
    if (!other || sent || typeof data !== "string" || !/^[\w-]+$/.test(data) || data.length > MAX_SIGNAL) return this.end(BAD);
    ws.serializeAttachment({ sent: true });
    other.send(JSON.stringify({ t: "signal", data }));
    // The guest answers last, so the introduction is over.
    if (role === "guest") await this.end(DONE);
  }

  async webSocketClose() { await this.end(LEFT); }
  async webSocketError() { await this.end(LEFT); }
  async alarm() { await this.end(EXPIRED); }

  private async end(code: number) {
    // The message arrives at once. The close itself can take several seconds to be noticed.
    for (const w of this.ctx.getWebSockets()) try { if (w.readyState === WebSocket.OPEN) w.send(JSON.stringify({ t: "end", code })); w.close(code); } catch { /* Already closed. */ }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}
