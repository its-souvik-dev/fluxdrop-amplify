import * as Y from "yjs";
import { INTRODUCER } from "@/config/introducer";
import type { Awareness } from "./presence";

const HAVE = 0, EDIT = 1;
const pack = (kind: number, data: Uint8Array) => { const m = new Uint8Array(data.length + 1); m[0] = kind; m.set(data, 1); return m; };

const WHY: Record<number, string> = {
  4404: "No live note has that code. Check the digits, or ask for a new code.",
  4410: "This live note has ended. Your copy stays on this device.",
  4413: "This note has reached the size limit for live notes, so your last change isn't being shared. Your copy stays on this device.",
  4423: "This note is full. Up to 20 people can write in one note at a time.",
  4426: "FluxDrop has been updated. Reload this page to open live notes. Your copy stays on this device.",
  4429: "Too many tries from this connection. Wait a minute, then try again.",
  4503: "No more live notes can be opened right now. Try again later.",
};

export interface RoomKey { code: string; key: string; token?: string }
/** Raised when notes can hold something older pages would damage. The service turns those pages away. */
const FORMAT = 2;
export interface NoteLink { close(): void; /** Swaps anything missing with the service now. "live" is reported once both have everything. */ sync(): void; end(token: string): void }

/**
 * Keeps a note in step with everyone else in it. If the connection drops, typing carries on,
 * and both sides swap whatever the other is missing when it returns.
 */
export function linkNote(doc: Y.Doc, who: Awareness, start: "new" | { code: string; key?: string }, on: {
  room: (r: RoomKey) => void; status: (s: "live" | "waiting") => void; end: (code: number, why: string) => void;
}): NoteLink {
  let ws: WebSocket, room: RoomKey | undefined, over = false, tries = 0;
  let edits: Uint8Array[] = [], moved = false;
  let flushing: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined, again: ReturnType<typeof setTimeout> | undefined, pong = 0;
  let late: ReturnType<typeof setTimeout> | undefined;

  const ready = () => ws.readyState === WebSocket.OPEN;
  const flush = () => {
    clearTimeout(flushing); flushing = undefined;
    if (!ready()) { edits = []; return; }
    if (edits.length) ws.send(pack(EDIT, Y.mergeUpdates(edits)));
    edits = [];
    // After the text, so a cursor never points at something others don't have yet.
    if (moved) ws.send(JSON.stringify({ t: "who", id: who.clientID, who: who.getLocalState() }));
    moved = false;
  };
  const soon = () => { flushing ??= setTimeout(flush, 60); };
  const edited = (u: Uint8Array, origin: unknown) => { if (origin !== "room" && ready()) { edits.push(u); soon(); } };

  const stop = (code: number) => {
    if (over) return;
    over = true;
    close();
    on.end(code, WHY[code] ?? "The live note can't be reached. Check your internet connection and try again.");
  };
  const retry = () => {
    clearInterval(beat);
    if (over) return;
    who.forget();
    // Never got in, so there is nothing to come back to.
    if (!room && !(typeof start === "object" && start.key)) return stop(0);
    on.status("waiting");
    clearTimeout(again);
    again = setTimeout(open, Math.min(6000, 500 * 2 ** tries++) * (0.7 + Math.random() * 0.6));
  };

  function open() {
    clearTimeout(again);
    const at = room ?? (start === "new" ? undefined : start);
    const mine = (ws = new WebSocket(`${INTRODUCER.replace(/^http/, "ws")}/note/${at ? at.code + (at.key ? `/${at.key}` : "") : "new"}?v=${FORMAT}`));
    mine.binaryType = "arraybuffer";
    mine.onmessage = (e: MessageEvent<string | ArrayBuffer>) => {
      if (over || mine !== ws) return;
      if (typeof e.data !== "string") {
        const m = new Uint8Array(e.data), body = m.subarray(1);
        try {
          if (m[0] === EDIT) Y.applyUpdate(doc, body, "room");
          else if (m[0] === HAVE) {
            const missing = Y.encodeStateAsUpdate(doc, body);
            if (missing.length > 2) mine.send(pack(EDIT, missing));
            tries = 0;
            clearTimeout(late);
            on.status("live");
          }
        } catch { /* A damaged message. The next reconnect puts it right. */ }
        return;
      }
      if (e.data === "pong") { pong = Date.now(); return; }
      let m: { t?: string; id?: number; who?: unknown; code?: string | number; key?: string; token?: string };
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === "note") {
        room = { code: String(m.code), key: String(m.key), ...((m.token ?? room?.token) && { token: m.token ?? room?.token }) };
        on.room(room);
        mine.send(pack(HAVE, Y.encodeStateVector(doc)));
        moved = true; flush();
        pong = Date.now();
        clearInterval(beat);
        beat = setInterval(() => { if (Date.now() - pong > 50_000) { mine.onclose = null; mine.close(); retry(); } else if (ready()) mine.send("ping"); }, 20_000);
      } else if (m.t === "who") who.receive(m.id!, m.who);
      else if (m.t === "left") who.forget([m.id!]);
      else if (m.t === "end") stop(Number(m.code));
    };
    mine.onclose = (e) => {
      if (mine !== ws || over) return;
      // Once inside, being rate limited or finding it full is worth waiting out.
      if (e.code === 4404 && (room || (typeof start === "object" && start.key))) return stop(4410);
      if (e.code in WHY && !(room && (e.code === 4423 || e.code === 4429))) return stop(e.code);
      retry();
    };
  }
  const wake = () => { if (!over && !ready() && ws.readyState !== WebSocket.CONNECTING) { tries = 0; open(); } };
  const seen = () => { if (document.visibilityState === "visible") wake(); };

  function close() {
    over = true;
    clearTimeout(flushing); clearTimeout(again); clearTimeout(late); clearInterval(beat);
    doc.off("update", edited);
    who.onLocal = null;
    removeEventListener("online", wake); removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", seen);
    ws.onclose = null;
    ws.close();
    who.forget();
  }
  doc.on("update", edited);
  who.onLocal = () => { moved = true; soon(); };
  addEventListener("online", wake); addEventListener("pagehide", flush); document.addEventListener("visibilitychange", seen);
  open();
  const sync = () => {
    if (over) return;
    if (!ready()) return wake();
    flush();
    ws.send(pack(HAVE, Y.encodeStateVector(doc)));
    // No answer means the connection has gone quietly, so start a new one.
    clearTimeout(late);
    late = setTimeout(() => { if (over) return; ws.onclose = null; ws.close(); tries = 0; retry(); }, 5000);
  };
  return { sync, close: () => { if (!over) { flush(); close(); } }, end: (token) => { if (ready()) ws.send(JSON.stringify({ t: "end", token })); } };
}
