import { safePath } from "@/utils/format";

export interface FileInfo { id: string; name: string; size: number; type: string }
export type Control =
  | { t: "hello"; name: string }
  | { t: "text"; text: string }
  | { t: "offer"; batch: string; files: FileInfo[] }
  | { t: "accept"; batch: string }
  | { t: "decline"; batch: string }
  | { t: "file"; id: string }
  | { t: "end"; id: string }
  | { t: "ack"; id: string; bytes: number }
  | { t: "saved"; id: string }
  | { t: "stop"; id: string; reason: "cancelled" | "failed" }
  /** Renamed when notes gained colours and tables, which older pages would delete. They ignore this. */
  | { t: "note2"; id: string; data: string; full: boolean }
  | { t: "rtc"; type: "offer" | "answer"; sdp: string }
  | { t: "screen"; on: boolean }
  | { t: "commit"; hash: string }
  | { t: "nonce"; value: string }
  | { t: "ready" }
  | { t: "bye" };

export const MAX_FILES = 2000;
export const MAX_TEXT = 200_000;
const id = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v);
const hex32 = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

/** The other device is not trusted: anything malformed is dropped, and names are made safe. */
export function parseControl(raw: string): Control | null {
  let m: Record<string, unknown>;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!m || typeof m !== "object") return null;
  switch (m.t) {
    case "hello": return str(m.name, 200) ? { t: "hello", name: m.name.replace(/[^\p{L}\p{N} .,'()-]/gu, "").slice(0, 40) || "Other device" } : null;
    case "text": return str(m.text, MAX_TEXT) ? { t: "text", text: m.text } : null;
    case "offer": {
      if (!id(m.batch) || !Array.isArray(m.files) || !m.files.length || m.files.length > MAX_FILES) return null;
      const files: FileInfo[] = [];
      for (const f of m.files as Record<string, unknown>[]) {
        if (!f || !id(f.id) || !str(f.name, 2000) || !str(f.type, 200) || !Number.isSafeInteger(f.size) || (f.size as number) < 0) return null;
        if (files.some((x) => x.id === f.id)) return null;
        files.push({ id: f.id, name: safePath(f.name), size: f.size as number, type: /^[\w.+-]+\/[\w.+-]+$/.test(f.type) ? f.type : "" });
      }
      return { t: "offer", batch: m.batch, files };
    }
    case "accept": case "decline": return id(m.batch) ? { t: m.t, batch: m.batch } : null;
    case "file": case "end": case "saved": return id(m.id) ? { t: m.t, id: m.id } : null;
    case "ack": return id(m.id) && Number.isSafeInteger(m.bytes) && (m.bytes as number) >= 0 ? { t: "ack", id: m.id, bytes: m.bytes as number } : null;
    case "stop": return id(m.id) ? { t: "stop", id: m.id, reason: m.reason === "cancelled" ? "cancelled" : "failed" } : null;
    case "note2": return id(m.id) && str(m.data, 4_000_000) ? { t: "note2", id: m.id, data: m.data, full: m.full === true } : null;
    case "rtc": return (m.type === "offer" || m.type === "answer") && str(m.sdp, 100_000) ? { t: "rtc", type: m.type, sdp: m.sdp } : null;
    case "screen": return { t: "screen", on: m.on === true };
    case "commit": return hex32(m.hash) ? { t: "commit", hash: m.hash } : null;
    case "nonce": return hex32(m.value) ? { t: "nonce", value: m.value } : null;
    case "ready": return { t: "ready" };
    case "bye": return { t: "bye" };
    default: return null;
  }
}

/** Long messages are cut into frames that every browser can carry. */
const FRAME = 12_000;
const MAX_FRAMES = 500;
export function toFrames(m: Control): string[] {
  const s = JSON.stringify(m);
  const out: string[] = [];
  for (let i = 0; i < s.length; i += FRAME) out.push(`${i + FRAME >= s.length ? "." : "+"}${s.slice(i, i + FRAME)}`);
  return out;
}
export class FrameReader {
  private parts: string[] = [];
  push(frame: string): Control | null {
    this.parts.push(frame.slice(1));
    if (this.parts.length > MAX_FRAMES) { this.parts = []; return null; }
    if (frame[0] === "+") return null;
    const whole = this.parts.join("");
    this.parts = [];
    return parseControl(whole);
  }
}
