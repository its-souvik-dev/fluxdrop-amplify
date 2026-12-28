import { Decrypter, Encrypter } from "age-encryption";
import type { CryptJob } from "@/types/crypt";
import { serve } from "./serve";

/** Uses the open age format (scrypt + ChaCha20-Poly1305), so locked files can also be opened with other age apps. */
serve<CryptJob, Blob>(async ({ op, file, passphrase }, progress) => {
  let read = 0;
  const source = file.stream().pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, c) { read += chunk.length; progress(read / file.size); c.enqueue(chunk); },
  }));
  if (op === "encrypt") {
    const e = new Encrypter();
    e.setPassphrase(passphrase);
    return new Response((await e.encrypt(source)) as ReadableStream<Uint8Array<ArrayBuffer>>).blob();
  }
  const d = new Decrypter();
  d.addPassphrase(passphrase);
  let stream: ReadableStream;
  try {
    stream = await d.decrypt(source);
  } catch (err) {
    throw new Error(/no identity|passphrase|match/i.test(String(err)) ? "That passphrase doesn't open this file. Check capitals and spaces." : "This isn't a file locked with FluxDrop or age, or it's damaged.");
  }
  try {
    return await new Response(stream).blob();
  } catch {
    throw new Error("This file was changed or cut short after it was locked, so it can't be opened safely.");
  }
});
