import { Unzip, UnzipInflate, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import type { ZipJob, ZipResult } from "@/types/zip";
import { safePath, uniqueNames } from "@/utils/format";
import { serve } from "./serve";

const MAX_ZIP = 3.9e9;
const MAX_OUT = 4e9;
const MAX_FILES = 20_000;
const PACKED = /\.(zip|gz|7z|rar|jpe?g|png|webp|avif|heic|gif|mp4|mov|webm|mp3|m4a|pdf|docx|xlsx|pptx|age)$/i;

serve<ZipJob, ZipResult>(async (job, progress) => {
  if (job.op === "zip") {
    const total = job.files.reduce((n, f) => n + f.file.size, 0);
    if (total > MAX_ZIP) throw new Error("ZIP files made here can hold up to 3.9 GB.");
    const parts: Blob[] = [];
    let buffered: Uint8Array<ArrayBuffer>[] = [];
    let held = 0;
    let fail: Error | null = null;
    const zip = new Zip((err, data) => {
      if (err) { fail = err; return; }
      buffered.push(data as Uint8Array<ArrayBuffer>);
      held += data.length;
      // Handing chunks to a Blob lets the browser move them out of memory.
      if (held > 16e6) { parts.push(new Blob(buffered)); buffered = []; held = 0; }
    });
    const names = uniqueNames(job.files.map((f) => safePath(f.path)));
    let done = 0;
    for (const [i, { file }] of job.files.entries()) {
      const store = job.level === 0 || PACKED.test(file.name);
      const entry = store ? new ZipPassThrough(names[i]!) : new ZipDeflate(names[i]!, { level: 6 });
      const mtime = new Date(file.lastModified);
      if (mtime.getFullYear() >= 1980 && mtime.getFullYear() < 2100) entry.mtime = mtime;
      zip.add(entry);
      const reader = file.stream().getReader();
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        entry.push(value);
        done += value.length;
        progress(total ? done / total : 1);
      }
      entry.push(new Uint8Array(0), true);
      if (fail) throw fail;
    }
    zip.end();
    return { op: "zip", blob: new Blob([...parts, ...buffered], { type: "application/zip" }) };
  }

  const head = new Uint8Array(await job.file.slice(0, 4).arrayBuffer());
  if (head[0] !== 0x50 || head[1] !== 0x4b) throw new Error("This isn't a ZIP file, or it's damaged.");
  const files: { path: string; parts: Uint8Array<ArrayBuffer>[]; done: boolean }[] = [];
  let out = 0;
  let fail: Error | null = null;
  const unzip = new Unzip((f) => {
    if (f.name.endsWith("/")) return;
    if (files.length >= MAX_FILES) { fail ??= new Error("This ZIP holds more than 20,000 files, which is too many to open here."); return; }
    const item = { path: safePath(f.name), parts: [] as Uint8Array<ArrayBuffer>[], done: false };
    files.push(item);
    f.ondata = (err, data, final) => {
      if (err) { fail ??= new Error("Part of this ZIP is damaged or password protected."); return; }
      out += data.length;
      if (out > MAX_OUT) { fail ??= new Error("This ZIP unpacks to more than 4 GB, so it was stopped to protect your device."); f.terminate(); return; }
      item.parts.push(data as Uint8Array<ArrayBuffer>);
      if (final) item.done = true;
    };
    try { f.start(); } catch { fail ??= new Error("This ZIP uses a compression method or password that isn't supported here."); }
  });
  unzip.register(UnzipInflate);
  const reader = job.file.stream().getReader();
  let read = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // Small steps mean a ZIP bomb is stopped soon after it starts to grow.
      for (let at = 0; at < value.length && !fail; at += 65536) unzip.push(value.subarray(at, at + 65536));
      if (fail) break;
      read += value.length;
      progress(read / job.file.size);
    }
    if (!fail) unzip.push(new Uint8Array(0), true);
  } catch { fail ??= new Error("Part of this ZIP is damaged or password protected."); }
  if (fail) throw fail;
  if (files.some((f) => !f.done)) throw new Error("This ZIP is incomplete. It may not have finished downloading.");
  const names = uniqueNames(files.map((f) => f.path));
  return { op: "unzip", files: files.map((f, i) => ({ path: names[i]!, blob: new Blob(f.parts) })) };
});
