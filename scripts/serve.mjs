// Serves out/ the way a static host does, including the rules in _headers.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const root = join(process.cwd(), "out");
const port = Number(process.env.PORT ?? 4173);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".wasm": "application/wasm", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };

const rules = [];
// BARE=1 sends no security headers, like AWS Amplify.
if (!process.env.BARE) for (const line of (await readFile(join(root, "_headers"), "utf8")).split("\n")) {
  if (line.startsWith("/")) rules.push({ prefix: line.trim().replace(/\*$/, ""), wild: line.trim().endsWith("*"), headers: [] });
  else if (line.trim()) rules.at(-1).headers.push([line.slice(0, line.indexOf(":")).trim(), line.slice(line.indexOf(":") + 1).trim()]);
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(root, normalize(path));
  if (!file.startsWith(root)) return res.writeHead(400).end();
  let status = 200;
  try { if ((await stat(file)).isDirectory()) file = join(file, "index.html"); await stat(file); } catch { file = join(root, "404.html"); status = 404; }
  for (const r of rules) if (r.wild ? path.startsWith(r.prefix) : path === r.prefix) for (const [k, v] of r.headers) res.setHeader(k, v);
  res.writeHead(status, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(await readFile(file));
}).listen(port, () => console.log(`http://localhost:${port}`));
