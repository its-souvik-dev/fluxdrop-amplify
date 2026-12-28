import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "@cantoo/pdf-lib";
import { unzipSync, zipSync } from "fflate";
import { ok, start, suite } from "./helpers.mjs";

const ctx = await start(4184);
const page = await (await ctx.browser.newContext({ acceptDownloads: true })).newPage();
ctx.watch(page, "page");
page.setDefaultTimeout(12000);
const open = (slug) => page.goto(`${ctx.base}/tools/${slug}/`);
const file = (name, buffer, mimeType = "application/octet-stream") => ({ name, mimeType, buffer: Buffer.from(buffer) });
const give = (...files) => page.getByTestId("tool-input").first().setInputFiles(files);
const save = async (button = page.getByTestId("save")) => {
  const [d] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return { name: d.suggestedFilename(), data: await readFile(await d.path()) };
};
const kind = (b) => b[0] === 0xff && b[1] === 0xd8 ? "jpeg" : b[1] === 0x50 && b[2] === 0x4e ? "png" : b.toString("latin1", 8, 12) === "WEBP" ? "webp" : b.toString("latin1", 4, 12) === "ftypavif" ? "avif" : "?";
const pdf = async (n, w = 300) => { const d = await PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([w + i, 400]).drawText(`Page ${i + 1}`, { x: 40, y: 200 }); return d.save(); };

await page.goto(ctx.base);
const photo = Buffer.from(await page.evaluate(async () => {
  const c = new OffscreenCanvas(1600, 1000); const x = c.getContext("2d");
  for (let i = 0; i < 900; i++) { x.fillStyle = `hsl(${(i * 47) % 360} 60% ${30 + (i % 50)}%)`; x.fillRect((i * 97) % 1600, (i * 61) % 1000, 160, 90); }
  return [...new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: 0.98 })).arrayBuffer())];
}));
// The same photo with a GPS position (22.5, 88.25) written into its EXIF block.
const exif = (() => {
  const b = Buffer.alloc(140); b.write("Exif\0\0", 0, "latin1"); const t = b.subarray(6);
  t.write("MM", 0); t.writeUInt16BE(42, 2); t.writeUInt32BE(8, 4);
  t.writeUInt16BE(1, 8); t.writeUInt16BE(0x8825, 10); t.writeUInt16BE(4, 12); t.writeUInt32BE(1, 14); t.writeUInt32BE(26, 18);
  t.writeUInt16BE(4, 26);
  const e = (i, tag, type, n, v) => { const o = 28 + i * 12; t.writeUInt16BE(tag, o); t.writeUInt16BE(type, o + 2); t.writeUInt32BE(n, o + 4); if (typeof v === "string") t.write(v, o + 8); else t.writeUInt32BE(v, o + 8); };
  e(0, 1, 2, 2, "N\0"); e(1, 2, 5, 3, 80); e(2, 3, 2, 2, "E\0"); e(3, 4, 5, 3, 104);
  [22, 1, 30, 1, 0, 1, 88, 1, 15, 1, 0, 1].forEach((v, i) => t.writeUInt32BE(v, 80 + i * 4));
  const head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(b.length + 2, 2); return Buffer.concat([head, b]);
})();
const located = Buffer.concat([photo.subarray(0, 2), exif, photo.subarray(2)]);

process.exit(await suite("files", [
  ["home suggests tools and warns about a location", async () => {
    await page.goto(ctx.base);
    await page.getByTestId("home-input").setInputFiles(file("trip.jpg", located, "image/jpeg"));
    await page.getByTestId("location-warning").waitFor();
  }],
  ["compresses a photo", async () => {
    await open("compress-image"); await give(file("a.jpg", photo, "image/jpeg"));
    await page.getByTestId("result-image").waitFor();
    const r = await save();
    ok(kind(r.data) === "jpeg" && r.data.length < photo.length * 0.8, `${kind(r.data)} ${r.data.length} of ${photo.length}`);
  }],
  ["converts to every format", async () => {
    await open("convert-image"); await give(file("a.jpg", photo, "image/jpeg"));
    for (const f of ["PNG", "WebP", "AVIF", "JPEG"]) {
      await page.getByRole("radio", { name: f }).click();
      const r = await save();
      ok(kind(r.data) === f.toLowerCase(), `${f} gave ${kind(r.data)} (${r.name})`);
    }
  }],
  ["resizes and crops", async () => {
    await open("resize-image"); await give(file("a.jpg", photo, "image/jpeg"));
    await page.getByRole("radio", { name: /square|1:1/i }).click();
    await page.getByLabel("Final width").fill("400");
    ok((await page.getByTestId("out-size").textContent()) === "400 × 400", await page.getByTestId("out-size").textContent());
    const r = await save();
    const size = await page.evaluate(async (d) => { const b = await createImageBitmap(new Blob([new Uint8Array(d)])); return `${b.width}x${b.height}`; }, [...r.data]);
    ok(size === "400x400", size);
  }],
  ["finds and removes the location without touching the picture", async () => {
    await open("remove-metadata"); await give(file("trip.jpg", located, "image/jpeg"));
    ok(/22\.5.*88\.25/s.test(await page.getByTestId("gps").textContent()), "coordinates not shown");
    const r = await save();
    ok(!r.data.includes("Exif") && r.data.subarray(-5000).equals(photo.subarray(-5000)), "picture data changed or EXIF left");
  }],
  ["merges PDFs in order", async () => {
    await open("merge-pdf"); await give(file("a.pdf", await pdf(2, 300), "application/pdf"), file("b.pdf", await pdf(3, 500), "application/pdf"));
    const d = await PDFDocument.load((await save()).data);
    ok(d.getPages().map((p) => p.getWidth()).join() === "300,301,500,501,502", d.getPages().map((p) => p.getWidth()).join());
  }],
  ["splits a PDF", async () => {
    await open("split-pdf"); await give(file("a.pdf", await pdf(6), "application/pdf"));
    await page.getByLabel("Pages to keep").fill("2-3, 6");
    const d = await PDFDocument.load((await save()).data);
    ok(d.getPages().map((p) => p.getWidth()).join() === "301,302,305", d.getPages().map((p) => p.getWidth()).join());
  }],
  ["turns and deletes PDF pages", async () => {
    await open("organize-pdf"); await give(file("a.pdf", await pdf(3), "application/pdf"));
    await page.getByRole("button", { name: /(turn|rotate).*page 1/i }).first().click();
    await page.getByRole("button", { name: /delete page 2/i }).click();
    const d = await PDFDocument.load((await save()).data);
    ok(d.getPageCount() === 2 && d.getPage(0).getRotation().angle % 360 !== 0 && d.getPage(1).getWidth() === 302, "wrong pages");
  }],
  ["makes a PDF from photos", async () => {
    await open("images-to-pdf"); await give(file("a.jpg", photo, "image/jpeg"), file("b.jpg", photo, "image/jpeg"));
    ok((await PDFDocument.load((await save()).data)).getPageCount() === 2, "wrong page count");
  }],
  ["locks and opens a file, and refuses a wrong passphrase", async () => {
    const secret = randomBytes(3e6);
    await open("encrypt-file"); await give(file("plan.bin", secret));
    await page.getByLabel("Passphrase", { exact: true }).fill("correct horse battery"); await page.getByLabel("Repeat passphrase").fill("correct horse battery");
    await page.getByRole("button", { name: "Lock file" }).click();
    const r = await save();
    ok(r.name === "plan.bin.age" && r.data.toString("latin1", 0, 21) === "age-encryption.org/v1", r.name);
    await open("encrypt-file"); await give(file(r.name, r.data));
    await page.getByLabel("Passphrase", { exact: true }).fill("wrong"); await page.getByRole("button", { name: "Open file" }).click();
    await page.getByText("That passphrase doesn't open this file").waitFor();
    await page.getByLabel("Passphrase", { exact: true }).fill("correct horse battery"); await page.getByRole("button", { name: "Open file" }).click();
    ok((await save()).data.equals(secret), "contents changed");
  }],
  ["hashes and compares", async () => {
    const d = randomBytes(5e6);
    await open("checksum"); await give(file("x.iso", d));
    for (const [n, a] of [["SHA-256", "sha256"], ["SHA-512", "sha512"], ["SHA-1", "sha1"], ["MD5", "md5"]]) ok(await page.locator(`[data-hash="${n}"]`).textContent() === createHash(a).update(d).digest("hex"), n);
    await page.getByLabel("Checksum from the publisher").fill(`${createHash("sha256").update(d).digest("hex").toUpperCase()}  x.iso`);
    await page.getByTestId("match").waitFor();
  }],
  ["zips and unzips", async () => {
    await open("zip"); await give(file("a.txt", "hello ".repeat(1000)), file("b.jpg", photo, "image/jpeg"));
    const r = await save();
    const z = unzipSync(r.data);
    ok(Buffer.from(z["b.jpg"]).equals(photo) && z["a.txt"].length === 6000, Object.keys(z).join());
    await open("zip"); await give(file("in.zip", zipSync({ "d/one.txt": Buffer.from("1"), "../evil.txt": Buffer.from("2") }), "application/zip"));
    await page.getByText("d/one.txt").waitFor();
    ok(await page.getByText("../").count() === 0, "unsafe path shown");
    await open("zip"); await give(file("bad.zip", "not a zip", "application/zip"));
    await page.getByText("This isn't a ZIP file, or it's damaged.").waitFor();
  }],
], ctx));
