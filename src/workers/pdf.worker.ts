import { degrees, PDFDocument } from "@cantoo/pdf-lib";
import { detect, inspect, strip } from "@/lib/image-metadata";
import type { PdfJob } from "@/types/pdf";
import { serve } from "./serve";

async function open(file: File) {
  try {
    return await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  } catch (e) {
    if (/encrypt|password/i.test(String(e))) throw new Error(`“${file.name}” is password protected. Remove the password in the app that made it, then try again.`);
    throw new Error(`“${file.name}” couldn't be read as a PDF. It may be damaged.`);
  }
}
const toBlob = async (doc: PDFDocument) => new Blob([(await doc.save()) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });

serve<PdfJob, Blob[]>(async (job, progress) => {
  if (job.op === "merge") {
    const out = await PDFDocument.create();
    for (const [i, file] of job.files.entries()) {
      const src = await open(file);
      for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page);
      progress((i + 1) / (job.files.length + 1));
    }
    return [await toBlob(out)];
  }
  if (job.op === "extract") {
    const src = await open(job.file);
    const blobs: Blob[] = [];
    for (const [i, group] of job.groups.entries()) {
      const out = await PDFDocument.create();
      for (const page of await out.copyPages(src, group)) out.addPage(page);
      blobs.push(await toBlob(out));
      progress((i + 1) / job.groups.length);
    }
    return blobs;
  }
  if (job.op === "organize") {
    const src = await open(job.file);
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, job.pages.map((p) => p.index));
    pages.forEach((page, i) => {
      page.setRotation(degrees((((page.getRotation().angle + job.pages[i]!.turn) % 360) + 360) % 360));
      out.addPage(page);
    });
    return [await toBlob(out)];
  }

  const out = await PDFDocument.create();
  for (const [i, file] of job.files.entries()) {
    const jpeg = await cleanJpeg(file);
    const image = await out.embedJpg(jpeg);
    // 150 dots per inch gives "same size as image" pages a sensible physical size.
    const natural = { w: (image.width * 72) / 150, h: (image.height * 72) / 150 };
    if (job.size === "fit") {
      const page = out.addPage([natural.w + job.margin * 2, natural.h + job.margin * 2]);
      page.drawImage(image, { x: job.margin, y: job.margin, width: natural.w, height: natural.h });
    } else {
      let [w, h] = job.size === "a4" ? [595.28, 841.89] : [612, 792];
      if (image.width > image.height) [w, h] = [h, w];
      const k = Math.min((w - job.margin * 2) / image.width, (h - job.margin * 2) / image.height);
      const dw = image.width * k;
      const dh = image.height * k;
      out.addPage([w, h]).drawImage(image, { x: (w - dw) / 2, y: (h - dh) / 2, width: dw, height: dh });
    }
    progress((i + 1) / (job.files.length + 1));
  }
  return [await toBlob(out)];
});

/** Upright JPEG bytes with no location or camera details inside the finished PDF. */
async function cleanJpeg(file: File): Promise<ArrayBuffer | Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    if (detect(bytes) === "jpeg" && inspect(bytes).orientation === 1) return strip(bytes);
  } catch { /* Fall through and redraw it. */ }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`This browser can't open “${file.name}”.`);
  }
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 })).arrayBuffer();
}
