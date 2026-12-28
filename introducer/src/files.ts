/**
 * Keeps encrypted files for a day so they can be collected with a six-digit code.
 *
 *   POST   /files              reserves space, returns a code and an upload ticket
 *   PUT    /data/:key/:part    takes one piece, whose exact size is fixed by the key
 *   POST   /files/:id          finishes, after which the code works
 *   GET    /files/:code        what the code stands for
 *   GET    /data/:key/:part    one piece back
 *   DELETE /files/:id          the sender changed their mind
 *
 * Files are encrypted before they get here. Without a password, the key is stored beside them.
 */
import { DurableObject } from "cloudflare:workers";
import type { Env } from "./index";

/** One piece: 8 MiB of file plus the 16 bytes encryption adds. The site uses the same number. */
const PIECE = 8 * 1024 * 1024 + 16;
const MAX_BYTES = 1_000_000_000 + 16 * 120;
const UPLOAD_TIME = 2 * 3600_000;
const KEEP = 24 * 3600_000;
const PER_VISITOR = 3e9;
/** Shared notes open at once. Each holds up to 1 MB, so together they stay well inside the free storage. */
const MAX_NOTES = 2000, NOTES_PER_VISITOR = 40;

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
const digest = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const pieces = (bytes: number) => Math.ceil(bytes / PIECE);
const short = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

type Refusal = { error: "big" | "full" | "yours" | "missing" | "broken" };
interface Row extends Record<string, SqlStorageValue> { id: string; code: string; key: string; upload: string; token: string; bytes: number; ready: number; lock: string; manifest: string; expires: number }

export class Shelf extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, code TEXT UNIQUE, key TEXT, upload TEXT, token TEXT, owner TEXT, bytes INTEGER, ready INTEGER DEFAULT 0, lock TEXT DEFAULT '', manifest TEXT DEFAULT '', expires INTEGER)`);
    this.sql.exec("CREATE TABLE IF NOT EXISTS salt (value TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS notes (code TEXT PRIMARY KEY, owner TEXT)");
  }

  private one(where: "id" | "code", value: string) { return this.sql.exec<Row>(`SELECT * FROM files WHERE ${where} = ? AND expires > ?`, value, Date.now()).toArray()[0]; }
  private sum(where = "1", ...v: string[]) { return this.sql.exec<{ n: number }>(`SELECT COALESCE(SUM(bytes), 0) AS n FROM files WHERE ${where}`, ...v).one().n; }

  /** Addresses are only kept scrambled, and only as long as the file or note. */
  private async scramble(visitor: string) {
    let salt = this.sql.exec<{ value: string }>("SELECT value FROM salt").toArray()[0]?.value;
    if (!salt) this.sql.exec("INSERT INTO salt VALUES (?)", (salt = hex(16)));
    return digest(salt + visitor);
  }

  /** Picks a free code for a shared note, unless there are too many already. */
  async openNote(visitor: string): Promise<string | null> {
    const owner = await this.scramble(visitor);
    const count = (where = "1", ...v: string[]) => this.sql.exec<{ c: number }>(`SELECT COUNT(*) AS c FROM notes WHERE ${where}`, ...v).one().c;
    if (count() >= MAX_NOTES || count("owner = ?", owner) >= NOTES_PER_VISITOR) return null;
    let code = "";
    do code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0"); while (this.sql.exec("SELECT 1 FROM notes WHERE code = ?", code).toArray().length);
    this.sql.exec("INSERT INTO notes VALUES (?, ?)", code, owner);
    return code;
  }
  closeNote(code: string) { this.sql.exec("DELETE FROM notes WHERE code = ?", code); }

  async reserve(bytes: number, visitor: string) {
    if (!Number.isSafeInteger(bytes) || bytes < 16 || bytes > MAX_BYTES) return { error: "big" } satisfies Refusal;
    const owner = await this.scramble(visitor);
    if (this.sum("owner = ?", owner) + bytes > PER_VISITOR) return { error: "yours" } satisfies Refusal;
    if (this.sum() + bytes > Number(this.env.MAX_STORED)) return { error: "full" } satisfies Refusal;

    let code = "";
    do code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0"); while (this.sql.exec("SELECT 1 FROM files WHERE code = ?", code).toArray().length);
    const id = hex(16), token = hex(16), key = `${bytes}-${id}`;
    // Space is taken before anything slow happens, so two requests can't both have the last of it.
    this.sql.exec("INSERT INTO files (id, code, key, upload, token, owner, bytes, expires) VALUES (?, ?, ?, '', ?, ?, ?, ?)", id, code, key, token, owner, bytes, Date.now() + UPLOAD_TIME);
    try {
      const { uploadId } = await this.env.FILES.createMultipartUpload(key);
      this.sql.exec("UPDATE files SET upload = ? WHERE id = ?", uploadId, id);
      await this.schedule();
      return { id, code, key, token, upload: uploadId };
    } catch (e) { this.sql.exec("DELETE FROM files WHERE id = ?", id); throw e; }
  }

  async finish(id: string, token: string, parts: R2UploadedPart[], lock: string, manifest: string) {
    const f = this.one("id", id);
    if (!f || f.token !== token || f.ready) return { error: "missing" } satisfies Refusal;
    try {
      const done = await this.env.FILES.resumeMultipartUpload(f.key, f.upload).complete(parts);
      if (done.size !== f.bytes) throw new Error("size");
    } catch { await this.remove(f); return { error: "broken" } satisfies Refusal; }
    const expires = Date.now() + KEEP;
    this.sql.exec("UPDATE files SET ready = 1, lock = ?, manifest = ?, expires = ? WHERE id = ?", lock, manifest, expires, id);
    await this.schedule();
    return { expires };
  }

  find(code: string) {
    const f = this.one("code", code);
    return f?.ready ? { key: f.key, bytes: f.bytes, lock: f.lock, manifest: f.manifest, expires: f.expires } : null;
  }

  async cancel(id: string, token: string) {
    const f = this.one("id", id);
    if (f && f.token === token) await this.remove(f);
  }

  private async remove(f: Row) {
    if (!f.ready && f.upload) await this.env.FILES.resumeMultipartUpload(f.key, f.upload).abort().catch(() => {});
    await this.env.FILES.delete(f.key);
    this.sql.exec("DELETE FROM files WHERE id = ?", f.id);
  }

  async alarm() {
    // If removal fails the alarm runs again, and the space stays counted until it works.
    for (const f of this.sql.exec<Row>("SELECT * FROM files WHERE expires <= ? LIMIT 50", Date.now()).toArray()) await this.remove(f);
    await this.schedule();
  }
  private async schedule() {
    const next = this.sql.exec<{ t: number | null }>("SELECT MIN(expires) AS t FROM files").one().t;
    if (next !== null) await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1000));
  }
}

const STATUS: Record<Refusal["error"], number> = { big: 413, yours: 429, full: 507, missing: 404, broken: 400 };

export async function files(request: Request, env: Env, path: string[], visitor: string): Promise<Response> {
  const shelf = () => env.SHELF.getByName("main");
  const say = (v: object | null, status = 200) => Response.json(v ?? { error: "missing" }, { status: v ? ("error" in v ? STATUS[v.error as Refusal["error"]] : status) : 404, headers: { "Cache-Control": "no-store" } });
  const body = async () => {
    if (Number(request.headers.get("Content-Length") ?? 1e9) > 600_000) return {};
    try { return ((await request.json()) ?? {}) as Record<string, unknown>; } catch { return {}; }
  };
  const [area, name = "", part = ""] = path;
  const { method } = request;

  if (area === "files" && method === "POST" && !name) {
    if (!(await env.HOSTS.limit({ key: `up ${visitor}` })).success) return say({ error: "yours" });
    return say(await shelf().reserve(Number((await body()).bytes), visitor));
  }
  if (area === "files" && method === "POST" && /^[0-9a-f]{32}$/.test(name)) {
    const b = await body();
    const parts = Array.isArray(b.parts) ? (b.parts as R2UploadedPart[]).slice(0, 200).map((p) => ({ partNumber: Number(p?.partNumber), etag: String(p?.etag).slice(0, 200) })) : [];
    if (!short(b.token, 64) || !short(b.lock, 500) || !short(b.manifest, 500_000)) return say({ error: "broken" });
    return say(await shelf().finish(name, b.token, parts, b.lock, b.manifest));
  }
  if (area === "files" && method === "DELETE") { await shelf().cancel(name, request.headers.get("X-Token") ?? ""); return say({}); }
  if (area === "files" && method === "GET" && /^\d{6}$/.test(name)) {
    if (!(await env.GUESSES.limit({ key: `get ${visitor}` })).success) return say({ error: "yours" });
    return say(await shelf().find(name));
  }

  const size = Number(/^(\d{1,10})-[0-9a-f]{32}$/.exec(name)?.[1]);
  const n = /^\d{1,3}$/.test(part) ? Number(part) : 0;
  if (area !== "data" || !size || n < 1 || n > pieces(size)) return say(null);
  const at = (n - 1) * PIECE, length = Math.min(PIECE, size - at);
  if (method === "PUT") {
    if (Number(request.headers.get("Content-Length")) !== length || !request.body) return say({ error: "broken" });
    try { return say({ etag: (await env.FILES.resumeMultipartUpload(name, request.headers.get("X-Upload") ?? "").uploadPart(n, request.body)).etag }); } catch { return say({ error: "broken" }); }
  }
  if (method === "GET") {
    const piece = await env.FILES.get(name, { range: { offset: at, length } });
    return piece ? new Response(piece.body, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(length), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }) : say(null);
  }
  return say(null);
}
