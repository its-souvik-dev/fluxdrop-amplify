// After `next build`: lock each page down to its own scripts, then build the service worker.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { amplifyFile, headersFile, introducer } from "./policy.mjs";

const out = "out";
const all = (await readdir(out, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`);

let pages = 0;
for (const f of all.filter((f) => f.endsWith(".html"))) {
  const html = await readFile(f, "utf8");
  const hashes = new Set();
  for (const m of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) hashes.add(`'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
  const csp = `script-src 'self' 'wasm-unsafe-eval' ${[...hashes].join(" ")}`;
  const next = html.replace(/<head>/, `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`);
  if (next === html) throw new Error(`No <head> in ${f}`);
  await writeFile(f, next);
  pages++;
}

const engines = JSON.parse(await readFile(`${out}/engines/index.json`, "utf8"));
const skip = /\/engines\/|\.wasm$|\/_headers$|\/customHttp\.yml$|\/sw\.js$|\.map$|\.DS_Store$|\/robots\.txt$/;
const files = [];
const hash = createHash("sha256");
let bytes = 0;
for (const f of all.filter((f) => !skip.test(f)).sort()) {
  const data = await readFile(f);
  hash.update(f).update(data);
  bytes += data.length;
  files.push(f.slice(out.length).replace(/\/index\.html$/, "/"));
}
const sw = (await readFile("scripts/sw-template.js", "utf8"))
  .replace("__SHELL__", `fluxdrop-shell-${hash.digest("hex").slice(0, 12)}`)
  .replace("__ENGINES__", engines.cache)
  .replace("__FILES__", JSON.stringify(files));
await writeFile(`${out}/sw.js`, sw);
await writeFile(`${out}/_headers`, headersFile());
await writeFile(`${out}/customHttp.yml`, amplifyFile());
// Amplify reads this copy when it builds from Git. A local test address must not end up in it.
if (process.env.FLUXDROP_INTRODUCER === undefined) await writeFile("customHttp.yml", amplifyFile());
console.log(introducer ? `Six-digit codes: on, through ${introducer}` : "Six-digit codes: off. Set \"introducer\" in site.config.json to turn them on.");
console.log(`Locked ${pages} pages. Offline copy: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB. Engines: ${(engines.bytes / 1e6).toFixed(1)} MB.`);
