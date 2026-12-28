/**
 * A note that several people edit at once, found by a six-digit code.
 *
 *   /note/new            opens one
 *   /note/123456         joins it. Limited, because codes can be guessed
 *   /note/123456/<key>   comes back after a dropped connection. Not limited, because keys can't be
 *
 * Edits are Yjs updates, so they merge in any order. The note is kept until 24 hours after the
 * last change, or until the person who opened it ends it. The service can read it.
 */
import { DurableObject } from "cloudflare:workers";
import * as Y from "yjs";
import type { Env } from "./index";

const KEEP = 24 * 3600_000;
const MAX_PEOPLE = 20;
const MAX_BYTES = 1_000_000;
const MAX_WHO = 2000;
/** Browsers say they're still here every 20 seconds. */
const GONE = 70_000;
const NOT_FOUND = 4404, ENDED = 4410, BIG = 4413, CROWDED = 4423, BAD = 4400;
/** First byte of each binary message. */
const HAVE = 0, EDIT = 1;
/** Pages from before notes had colours and tables delete what they don't recognise, for everyone. */
const FORMAT = 2;

const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
const pack = (kind: number, data: Uint8Array) => { const m = new Uint8Array(data.length + 1); m[0] = kind; m.set(data, 1); return m; };
interface Tag { id?: number; who?: string; since: number }
interface Meta extends Record<string, SqlStorageValue> { code: string; key: string; token: string }

export class Note extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  private doc: Y.Doc | null = null;
  private bytes = 0;
  private waiting: Uint8Array[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private extended = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered without waking the note, so an idle one costs nothing.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /** Looking must not write, or guessing codes would leave empty notes behind. */
  private meta(): Meta | null {
    if (!this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'meta'").toArray().length) return null;
    return this.sql.exec<Meta>("SELECT * FROM meta").toArray()[0] ?? null;
  }
  private open(): Y.Doc {
    if (this.doc) return this.doc;
    const doc = new Y.Doc();
    this.bytes = 0;
    for (const { data } of this.sql.exec<{ data: ArrayBuffer }>("SELECT data FROM edits ORDER BY n")) { Y.applyUpdate(doc, new Uint8Array(data)); this.bytes += data.byteLength; }
    return (this.doc = doc);
  }
  private tag(ws: WebSocket) { return ws.deserializeAttachment() as Tag; }
  private people() { return this.ctx.getWebSockets().filter((w) => w.readyState === WebSocket.OPEN); }
  private tell(m: string | Uint8Array, except?: WebSocket) { for (const w of this.people()) if (w !== except) try { w.send(m); } catch { /* Leaving. */ } }

  async fetch(request: Request): Promise<Response> {
    const [, action, code = "", key] = new URL(request.url).pathname.split("/");
    let meta = this.meta();
    if (action === "new") {
      if (meta) return new Response(null, { status: 409 });
      this.sql.exec("CREATE TABLE meta (code TEXT, key TEXT, token TEXT)");
      this.sql.exec("CREATE TABLE edits (n INTEGER PRIMARY KEY, data BLOB)");
      meta = { code, key: hex(), token: hex() };
      this.sql.exec("INSERT INTO meta VALUES (?, ?, ?)", meta.code, meta.key, meta.token);
    } else if (!meta || (key !== undefined && key !== meta.key)) return new Response(null, { status: 404 });
    this.sweep();
    if (this.people().length >= MAX_PEOPLE) return new Response(null, { status: 423 });
    await this.extend();

    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ since: Date.now() } satisfies Tag);
    server.send(JSON.stringify({ t: "note", code: meta.code, key: meta.key, ...(action === "new" && { token: meta.token }) }));
    for (const w of this.people()) { const { id, who } = this.tag(w); if (w !== server && who) server.send(JSON.stringify({ t: "who", id, who: JSON.parse(who) })); }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    if (typeof data === "string") return this.words(ws, data);
    const m = new Uint8Array(data);
    if (!m.length || !this.meta()) return ws.close(BAD);
    const doc = this.open();
    const body = m.subarray(1);
    try {
      if (m[0] === HAVE) {
        ws.send(pack(EDIT, Y.encodeStateAsUpdate(doc, body)));
        ws.send(pack(HAVE, Y.encodeStateVector(doc)));
      } else if (m[0] === EDIT) {
        if (this.bytes + body.length > MAX_BYTES) this.squash();
        if (this.bytes + body.length > MAX_BYTES) return ws.close(BIG);
        Y.applyUpdate(doc, body);
        this.bytes += body.length;
        this.waiting.push(body.slice());
        this.tell(m, ws);
        // One write every two seconds, however fast people type. Browsers send again anything lost.
        this.timer ??= setTimeout(() => this.write(), 2000);
        await this.extend();
      }
    } catch { ws.close(BAD); }
  }

  private async words(ws: WebSocket, data: string) {
    let m: { t?: unknown; id?: unknown; who?: unknown; token?: unknown };
    try { m = JSON.parse(data); } catch { return ws.close(BAD); }
    if (m?.t === "end" && m.token === this.meta()?.token) return this.wipe();
    const who = JSON.stringify(m?.who ?? null);
    if (m?.t !== "who" || !Number.isSafeInteger(m.id) || who.length > MAX_WHO) return;
    const tag = this.tag(ws), id = m.id as number;
    if (tag.id !== undefined && tag.id !== id) return ws.close(BAD);
    // The same browser coming back before its old connection was noticed as lost.
    if (tag.id === undefined) for (const w of this.people()) if (w !== ws && this.tag(w).id === id) { w.serializeAttachment({ since: 0 } satisfies Tag); w.close(BAD); }
    ws.serializeAttachment({ ...tag, id, who } satisfies Tag);
    this.tell(JSON.stringify({ t: "who", id, who: m.who }), ws);
    this.sweep();
  }

  /** Notices people whose connection vanished without a goodbye. */
  private sweep() {
    for (const w of this.people()) {
      const seen = Math.max(this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0, this.tag(w).since);
      if (Date.now() - seen > GONE) { this.left(w); w.close(BAD); }
    }
  }
  private left(ws: WebSocket) {
    const { id } = this.tag(ws);
    if (id !== undefined) this.tell(JSON.stringify({ t: "left", id }), ws);
    ws.serializeAttachment({ since: 0 } satisfies Tag);
  }
  async webSocketClose(ws: WebSocket) { this.left(ws); if (!this.people().some((w) => w !== ws)) this.write(); }
  async webSocketError(ws: WebSocket) { await this.webSocketClose(ws); }

  private write() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.waiting.length || !this.meta()) return;
    this.sql.exec("INSERT INTO edits (data) VALUES (?)", Y.mergeUpdates(this.waiting));
    this.waiting = [];
    if (this.sql.exec<{ c: number }>("SELECT COUNT(*) AS c FROM edits").one().c > 60) this.squash();
  }
  /** Replaces the history with the note as it is now. */
  private squash() {
    const all = Y.encodeStateAsUpdate(this.open());
    this.ctx.storage.transactionSync(() => { this.sql.exec("DELETE FROM edits"); this.sql.exec("INSERT INTO edits (data) VALUES (?)", all); });
    this.waiting = [];
    this.bytes = all.length;
  }
  private async extend() {
    if (Date.now() - this.extended < 1800_000) return;
    this.extended = Date.now();
    await this.ctx.storage.setAlarm(Date.now() + KEEP);
  }
  async alarm() {
    this.sweep();
    if (this.people().length) { this.extended = 0; await this.extend(); } else await this.wipe();
  }
  private async wipe() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    const code = this.meta()?.code;
    this.tell(JSON.stringify({ t: "end", code: ENDED }));
    for (const w of this.people()) w.close(ENDED);
    this.doc = null; this.waiting = []; this.bytes = 0; this.extended = 0;
    if (code) await this.env.SHELF.getByName("main").closeNote(code);
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}

/** Sends a connection to its note, or says why it can't. */
export async function note(request: Request, env: Env, path: string[], visitor: string, refuse: (code: number) => Response): Promise<Response> {
  const [, code = "", key] = path;
  // The oldest pages say nothing about their version and don't know 4426, so they get a reason they can show.
  const version = new URL(request.url).searchParams.get("v");
  if (!(Number(version) >= FORMAT)) return refuse(version ? 4426 : 4503);
  const go = (code: string, to: string) => env.NOTES.getByName(code).fetch(new Request(`https://note${to}`, request));
  if (code === "new") {
    if (!(await env.HOSTS.limit({ key: `note ${visitor}` })).success) return refuse(4429);
    const shelf = env.SHELF.getByName("main");
    const fresh = await shelf.openNote(visitor);
    if (!fresh) return refuse(4503);
    const res = await go(fresh, `/new/${fresh}`);
    if (res.status === 101) return res;
    await shelf.closeNote(fresh);
    return refuse(4503);
  }
  if (!/^\d{6}$/.test(code) || (key !== undefined && !/^[0-9a-f]{32}$/.test(key))) return refuse(NOT_FOUND);
  if (key === undefined && !(await env.GUESSES.limit({ key: `note ${visitor}` })).success) return refuse(4429);
  const res = await go(code, `/in/${code}${key ? `/${key}` : ""}`);
  return res.status === 101 ? res : refuse(res.status === 423 ? CROWDED : NOT_FOUND);
}
