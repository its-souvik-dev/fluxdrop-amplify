import { detect, strip } from "@/lib/image-metadata";
import type { ImageFormat, ImageJob, ImageResult } from "@/types/image";
import { serve } from "./serve";

const MAX_PIXELS = 80_000_000;
const locateFile = (name: string) => `${self.location.origin}/engines/${name}`;

type Encode = (data: ImageData, options?: Record<string, unknown>) => Promise<ArrayBuffer>;
const ready = new Map<ImageFormat, Promise<Encode>>();

function encoder(format: "jpeg" | "webp" | "avif"): Promise<Encode> {
  let p = ready.get(format);
  if (!p) {
    p = (async () => {
      if (format === "avif") {
        // The package's own entry also pulls in a multi-threaded build whose worker imports itself,
        // which hangs the bundler. It needs special hosting headers anyway, so use the plain build.
        const [{ default: create }, { defaultOptions }] = await Promise.all([import("@jsquash/avif/codec/enc/avif_enc.js"), import("@jsquash/avif/meta")]);
        const codec = await create({ noInitialRun: true, locateFile });
        return async (data, options) => {
          const out = codec.encode(new Uint8Array(data.data.buffer), data.width, data.height, { ...defaultOptions, ...options });
          if (!out) throw new Error("This image couldn't be saved as AVIF.");
          return out.buffer as ArrayBuffer;
        };
      }
      const mod = format === "jpeg" ? await import("@jsquash/jpeg/encode") : await import("@jsquash/webp/encode");
      await (mod.init as (m?: WebAssembly.Module, o?: object) => Promise<unknown>)(undefined, { locateFile });
      return mod.default as unknown as Encode;
    })();
    ready.set(format, p);
    p.catch(() => ready.delete(format));
  }
  return p;
}

function autoFormat(file: File): ImageFormat {
  if (/jpe?g/i.test(file.type)) return "jpeg";
  if (/avif/i.test(file.type)) return "avif";
  return "webp";
}

serve<ImageJob, ImageResult>(async (job) => {
  const { file } = job;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(/hei[cf]/i.test(file.type + file.name)
      ? "This browser can't open HEIC photos. Safari can, or export the photo as JPEG first."
      : "This browser can't open that image. It may be damaged or an unusual format.");
  }
  const crop = job.crop ?? { x: 0, y: 0, w: bitmap.width, h: bitmap.height };
  let width = job.width ?? crop.w;
  let height = job.height ?? crop.h;
  if (job.maxSide && Math.max(width, height) > job.maxSide) {
    const k = job.maxSide / Math.max(width, height);
    width *= k;
    height *= k;
  }
  width = Math.max(1, Math.round(width));
  height = Math.max(1, Math.round(height));
  if (width * height > MAX_PIXELS) { bitmap.close(); throw new Error("That is more than 80 megapixels, which is too large to process safely here."); }

  const format = job.format === "auto" ? autoFormat(file) : job.format;
  let canvas = new OffscreenCanvas(width, height);
  let ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  if (format === "jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height); }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);
  bitmap.close();

  let blob: Blob;
  if (format === "png") blob = await canvas.convertToBlob({ type: "image/png" });
  else {
    const data = ctx.getImageData(0, 0, width, height);
    const encode = await encoder(format);
    const options = format === "avif" ? { quality: Math.round(job.quality * 0.8), speed: 8 } : { quality: job.quality };
    blob = new Blob([await encode(data, options)], { type: `image/${format}` });
  }
  canvas.width = canvas.height = 0;

  if (job.keepSmaller && blob.size >= file.size && file.type === `image/${format}` && !job.maxSide) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (detect(bytes)) return { blob: new Blob([strip(bytes)], { type: file.type }), width, height, format, keptOriginal: true };
  }
  return { blob, width, height, format, keptOriginal: false };
});
