import { INTRODUCER } from "@/config/introducer";
import { safePath, uniqueNames } from "@/utils/format";

/** Same numbers as introducer/src/files.ts. */
const PIECE = 8 * 1024 * 1024;
const TAG = 16;
export const MAX_SHARE = 1_000_000_000;
const AT_ONCE = 3;
/** A piece that moves no data for this long is dropped and tried again. */
const STALL = 15_000;
const ROUNDS = 600_000;
const MANIFEST = 0xffffffff;

export interface SharedFile { name: string; size: number; type: string; /** Typed in, not a file. */ text?: boolean }
export interface Ticket { id: string; code: string; token: string; expires: number }
export interface Found { key: string; bytes: number; lock: Lock; manifest: string; expires: number }
export interface Opened { key: CryptoKey; files: SharedFile[]; size: number }
/** `k` is the file key itself. With a password it's `w`, which only the password can open. */
type Lock = { k: string } | { s: string; w: string };

const b64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** Every transfer has its own key, so numbering the pieces never repeats a key and number together. */
const iv = (n: number) => { const b = new Uint8Array(12); new DataView(b.buffer).setUint32(8, n); return b; };
const piecesIn = (size: number) => Math.max(1, Math.ceil(size / PIECE));
const importKey = (raw: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
async function fromPassword(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

const WHY: Record<number, string> = {
  404: "Nothing is stored under that code. Check the digits. Codes stop working after 24 hours. If the other person is using Nearby, choose Nearby here too. For a live note, open Notepad.",
  413: "That's over the 1 GB limit. Send it directly instead, which has no limit.",
  429: "Too many tries from this connection. Wait a minute, then try again.",
  507: "Storage is full right now. Try again later, or send directly.",
};
export class CloudError extends Error { constructor(readonly status: number, message?: string) { super(message ?? WHY[status] ?? "The file service had a problem. Try again in a moment."); } }
const offline = () => new CloudError(0, "The file service can't be reached. Check your internet connection and try again.");

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(INTRODUCER + path, init); } catch (e) { if ((e as Error).name === "AbortError") throw e; throw offline(); }
  if (!r.ok) throw new CloudError(r.status);
  return r.json() as Promise<T>;
}
const post = (v: object): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });

/** Tries again after a dropped connection, but not after a clear refusal. */
async function steady<T>(job: () => Promise<T>, signal: AbortSignal): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await job(); } catch (e) {
      const refused = e instanceof CloudError && e.status >= 400 && e.status < 500;
      if (signal.aborted || refused || i >= 4) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
      signal.throwIfAborted();
    }
  }
}

/** fetch can't report upload progress, so this uses the older API. */
function put(path: string, upload: string, data: ArrayBuffer, onBytes: (n: number) => void, signal: AbortSignal): Promise<{ etag: string }> {
  return new Promise((done, fail) => {
    const x = new XMLHttpRequest();
    const stop = () => x.abort();
    let stalled = false, timer = 0;
    // Once everything is sent, storing the piece can take a while without any sign of progress.
    const alive = (wait = STALL) => { clearTimeout(timer); timer = window.setTimeout(() => { stalled = true; x.abort(); }, wait); };
    x.open("PUT", INTRODUCER + path);
    x.setRequestHeader("X-Upload", upload);
    x.responseType = "json";
    x.upload.onprogress = (e) => { onBytes(e.loaded); alive(e.loaded === e.total ? 60_000 : STALL); };
    x.onload = () => (x.status === 200 ? done(x.response) : fail(new CloudError(x.status)));
    x.onerror = () => fail(offline());
    x.onabort = () => fail(stalled ? offline() : new DOMException("Stopped", "AbortError"));
    x.onloadend = () => { clearTimeout(timer); signal.removeEventListener("abort", stop); };
    signal.addEventListener("abort", stop);
    alive();
    x.send(data);
  });
}

async function pool(count: number, job: (i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, count) }, async () => { while (next < count) await job(next++); }));
}

/** Encrypts here, uploads the result, and returns the code for it. */
export async function upload(list: { file: File; name: string; text?: boolean }[], password: string, onProgress: (v: number) => void, signal: AbortSignal): Promise<Ticket> {
  const whole = new Blob(list.map((l) => l.file));
  if (whole.size > MAX_SHARE) throw new CloudError(413);
  const names = uniqueNames(list.map((l) => l.name));
  const count = piecesIn(whole.size);
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const key = await importKey(raw);
  const manifest = JSON.stringify(list.map((l, i): SharedFile => ({ name: names[i]!, size: l.file.size, type: l.file.type, ...(l.text && { text: true }) })));
  const sealed = b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv(MANIFEST) }, key, new TextEncoder().encode(manifest))));
  if (sealed.length > 480_000) throw new CloudError(0, "That's too many files for one code. Zip them first.");
  let lock: Lock = { k: b64(raw) };
  if (password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    lock = { s: b64(salt), w: b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv(0) }, await fromPassword(password, salt), raw))) };
  }

  const bytes = whole.size + count * TAG;
  const t = await call<{ id: string; code: string; key: string; token: string; upload: string }>("/files", { ...post({ bytes }), signal });
  const stopAll = new AbortController();
  const both = AbortSignal.any([signal, stopAll.signal]);
  try {
    const parts: { partNumber: number; etag: string }[] = [];
    const sent = new Array<number>(count).fill(0);
    await pool(count, async (i) => {
      both.throwIfAborted();
      let plain: ArrayBuffer;
      try { plain = await whole.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer(); } catch { throw new CloudError(0, "A file changed or moved while it was being sent. Add it again."); }
      const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv(i) }, key, plain);
      const { etag } = await steady(() => put(`/data/${t.key}/${i + 1}`, t.upload, data, (n) => { sent[i] = n; onProgress(sent.reduce((a, b) => a + b, 0) / bytes); }, both), both);
      parts.push({ partNumber: i + 1, etag });
    });
    parts.sort((a, b) => a.partNumber - b.partNumber);
    const { expires } = await call<{ expires: number }>(`/files/${t.id}`, { ...post({ token: t.token, parts, lock: JSON.stringify(lock), manifest: sealed }), signal });
    return { id: t.id, code: t.code, token: t.token, expires };
  } catch (e) {
    stopAll.abort();
    void remove(t).catch(() => {});
    throw e;
  }
}

export const remove = (t: { id: string; token: string }) => call(`/files/${t.id}`, { method: "DELETE", headers: { "X-Token": t.token }, keepalive: true });

export async function find(code: string): Promise<Found> {
  const f = await call<{ key: string; bytes: number; lock: string; manifest: string; expires: number }>(`/files/${code}`);
  return { ...f, lock: JSON.parse(f.lock) as Lock };
}
export const needsPassword = (f: Found) => "w" in f.lock;

export async function openShare(f: Found, password = ""): Promise<Opened> {
  let raw: Uint8Array<ArrayBuffer>;
  if ("w" in f.lock) {
    try { raw = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv(0) }, await fromPassword(password, unb64(f.lock.s)), unb64(f.lock.w))); } catch { throw new CloudError(0, "That password doesn't open these files."); }
  } else raw = unb64(f.lock.k);
  const key = await importKey(raw);
  let list: SharedFile[];
  try { list = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv(MANIFEST) }, key, unb64(f.manifest)))); } catch { throw new CloudError(0, "These files are damaged and can't be opened."); }
  // The list was written by whoever sent the files, so it's checked like anything else from outside.
  const files = (Array.isArray(list) ? list : []).filter((x) => x && typeof x.name === "string" && Number.isSafeInteger(x.size) && x.size >= 0)
    .map((x): SharedFile => ({ name: safePath(x.name), size: x.size, type: /^[\w.+-]+\/[\w.+-]+$/.test(x.type) ? x.type : "", text: x.text === true }));
  const size = files.reduce((n, x) => n + x.size, 0);
  if (!files.length || size + piecesIn(size) * TAG !== f.bytes) throw new CloudError(0, "These files are damaged and can't be opened.");
  return { key, files, size };
}

/** Hands over decrypted bytes in order. Fetches a little ahead, and waits when `take` is slow. */
export async function download(f: Found, o: Opened, take: (data: Uint8Array<ArrayBuffer>) => Promise<void>, onProgress: (v: number) => void, signal: AbortSignal) {
  const count = piecesIn(o.size);
  const got = new Array<number>(count).fill(0);
  const get = (i: number) => steady(async () => {
    const size = Math.min(PIECE + TAG, f.bytes - i * (PIECE + TAG));
    const data = new Uint8Array(size);
    const stall = new AbortController();
    let timer = 0, at = 0, r: Response;
    const alive = () => { clearTimeout(timer); timer = window.setTimeout(() => stall.abort(), STALL); };
    try {
      alive();
      r = await fetch(`${INTRODUCER}/data/${f.key}/${i + 1}`, { signal: AbortSignal.any([signal, stall.signal]) });
      if (r.ok) for (const reader = r.body!.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (at + value.length > size) throw new Error("size");
        data.set(value, at);
        got[i] = at += value.length;
        alive();
        onProgress(got.reduce((a, b) => a + b, 0) / f.bytes);
      }
    } catch (e) { if (signal.aborted) throw e; throw offline(); } finally { clearTimeout(timer); }
    if (!r.ok) throw new CloudError(r.status, r.status === 404 ? "These files have just been removed." : undefined);
    try { return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv(i) }, o.key, data)); } catch { throw new CloudError(400, "Part of the download was damaged. Try again."); }
  }, signal);
  const ahead: Promise<Uint8Array<ArrayBuffer>>[] = [];
  for (let i = 0; i < count; i++) {
    while (ahead.length < AT_ONCE && i + ahead.length < count) { const p = get(i + ahead.length); p.catch(() => {}); ahead.push(p); }
    await take(await ahead.shift()!);
  }
}
