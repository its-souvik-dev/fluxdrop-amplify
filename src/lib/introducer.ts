import { INTRODUCER } from "@/config/introducer";

/** A short conversation with the introducer. It ends as soon as both devices have each other's details. */
export interface Lobby {
  /** Settles when the other device arrives. */
  joined: Promise<void>;
  /** The other device's connection details. */
  signal: Promise<string>;
  send(signal: string): void;
  close(): void;
}

const WHY: Record<number, string> = {
  4404: "No device is showing that code. Check the digits, or get a new code on the other device.",
  4408: "That code ran out. Get a new one.",
  4410: "The other device left before connecting. Get a new code and try again.",
  4429: "Too many tries. Wait a minute, then try again.",
  4503: "Codes are busy right now. Try again in a moment, or use QR codes.",
};
const LOST = "The code service can't be reached. Check your internet connection, or use QR codes, which don't need it.";

function open(path: string, onCode?: (code: string) => void): Lobby {
  const ws = new WebSocket(INTRODUCER.replace(/^http/, "ws") + path);
  const joined = Promise.withResolvers<void>();
  const signal = Promise.withResolvers<string>();
  // Either may fail while nobody is waiting on it yet.
  joined.promise.catch(() => {});
  signal.promise.catch(() => {});
  const end = (code: number) => { const err = new Error(WHY[code] ?? LOST); joined.reject(err); signal.reject(err); };
  ws.onmessage = (e) => {
    let m: { t?: unknown; code?: unknown; data?: unknown };
    try { m = JSON.parse(String(e.data)); } catch { return; }
    if (m?.t === "code" && typeof m.code === "string" && /^\d{6}$/.test(m.code)) onCode?.(m.code);
    else if (m?.t === "joined") joined.resolve();
    else if (m?.t === "signal" && typeof m.data === "string") signal.resolve(m.data);
    else if (m?.t === "end" && typeof m.code === "number") { end(m.code); ws.close(); }
  };
  ws.onclose = (e) => end(e.code);
  return { joined: joined.promise, signal: signal.promise, send: (s) => ws.send(s), close: () => ws.close() };
}

export const openRoom = (onCode: (code: string) => void) => open("/host", onCode);
export const enterRoom = (code: string) => open(`/join/${code}`);
