import { createMD5, createSHA1, createSHA256, createSHA512 } from "hash-wasm";
import { serve } from "./serve";

export type Hashes = Record<"SHA-256" | "SHA-512" | "SHA-1" | "MD5", string>;

serve<File, Hashes>(async (file, progress) => {
  const [a, b, c, d] = await Promise.all([createSHA256(), createSHA512(), createSHA1(), createMD5()]);
  const size = 4 * 1024 * 1024;
  for (let at = 0; at < file.size; at += size) {
    const chunk = new Uint8Array(await file.slice(at, at + size).arrayBuffer());
    for (const h of [a, b, c, d]) h.update(chunk);
    progress(Math.min(1, (at + size) / file.size));
  }
  return { "SHA-256": a.digest(), "SHA-512": b.digest(), "SHA-1": c.digest(), MD5: d.digest() };
});
