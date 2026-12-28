/** Random and time-ordered identifiers, all from the browser's secure random source. */
export type IdKind = "v4" | "v7" | "ulid" | "nano";
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const uuid = (b: Uint8Array) => { const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const URL_SAFE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

/** The first six bytes hold the time in milliseconds, so these sort by when they were made. */
function stamped(size: number, now: number) { const b = random(size); for (let i = 5, t = now; i >= 0; i--, t = Math.floor(t / 256)) b[i] = t % 256; return b; }

export function makeId(kind: IdKind, now = Date.now()): string {
  if (kind === "nano") return Array.from(random(21), (x) => URL_SAFE[x & 63]).join("");
  if (kind === "ulid") {
    let n = 0n, out = "";
    for (const x of stamped(16, now)) n = (n << 8n) | BigInt(x);
    for (let i = 0; i < 26; i++, n >>= 5n) out = CROCKFORD[Number(n & 31n)] + out;
    return out;
  }
  const b = kind === "v7" ? stamped(16, now) : random(16);
  b[6] = (b[6]! & 0x0f) | (kind === "v7" ? 0x70 : 0x40);
  b[8] = (b[8]! & 0x3f) | 0x80;
  return uuid(b);
}

/** Says what an identifier is, and when it was made if it carries that. */
export function readId(text: string): { name: string; time?: number } | null {
  const s = text.trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
    const h = s.replace(/-/g, "");
    if (/^0+$/.test(h)) return { name: "Empty UUID" };
    const v = parseInt(h[12]!, 16);
    if (!/[89ab]/i.test(h[16]!) || v < 1 || v > 8) return { name: "UUID in an unusual form" };
    if (v === 7) return { name: "UUID version 7", time: parseInt(h.slice(0, 12), 16) };
    // Version 1 counts tenths of microseconds from October 1582.
    if (v === 1) return { name: "UUID version 1", time: Number((BigInt(`0x${h.slice(13, 16)}${h.slice(8, 12)}${h.slice(0, 8)}`) - 122192928000000000n) / 10000n) };
    return { name: `UUID version ${v}` };
  }
  if (/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(s)) return { name: "ULID", time: [...s.slice(0, 10).toUpperCase()].reduce((n, c) => n * 32 + CROCKFORD.indexOf(c), 0) };
  return null;
}
