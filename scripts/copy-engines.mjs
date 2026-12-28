// Copies WebAssembly engines and PDF.js data out of node_modules so the site
// serves every byte itself. Nothing is ever loaded from a CDN.
import { cp, mkdir, rm } from "node:fs/promises";

const out = "public/engines";
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const m = "node_modules";
await Promise.all([
  cp(`${m}/@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm`, `${out}/mozjpeg_enc.wasm`),
  cp(`${m}/@jsquash/webp/codec/enc/webp_enc.wasm`, `${out}/webp_enc.wasm`),
  cp(`${m}/@jsquash/webp/codec/enc/webp_enc_simd.wasm`, `${out}/webp_enc_simd.wasm`),
  cp(`${m}/@jsquash/avif/codec/enc/avif_enc.wasm`, `${out}/avif_enc.wasm`),
  cp(`${m}/zxing-wasm/dist/reader/zxing_reader.wasm`, `${out}/zxing_reader.wasm`),
  cp(`${m}/pdfjs-dist/build/pdf.worker.min.mjs`, `${out}/pdf.worker.min.mjs`),
  cp(`${m}/pdfjs-dist/cmaps`, `${out}/cmaps`, { recursive: true }),
  cp(`${m}/pdfjs-dist/standard_fonts`, `${out}/standard_fonts`, { recursive: true }),
  cp(`${m}/pdfjs-dist/wasm`, `${out}/pdfwasm`, { recursive: true }),
]);
console.log("Engines copied to", out);

// A list of every engine file, so "Save for offline" can fetch them all.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
const hash = createHash("sha256");
let bytes = 0;
const files = [];
for (const f of (await readdir(out, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && !f.name.startsWith("LICENSE")).map((f) => `${f.parentPath}/${f.name}`).sort()) {
  const data = await readFile(f);
  hash.update(f).update(data);
  bytes += data.length;
  files.push(f.replace(/^public/, ""));
}
await writeFile(`${out}/index.json`, JSON.stringify({ cache: `fluxdrop-engines-${hash.digest("hex").slice(0, 12)}`, bytes, files }));
