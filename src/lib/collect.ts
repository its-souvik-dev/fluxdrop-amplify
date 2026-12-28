import { saveWorker } from "@/workers/create";
import { CloudError, download, type Found, type Opened } from "./cloud";

/** Downloads and decrypts straight to the browser's private storage, so files can be larger than memory. */
export async function collect(f: Found, o: Opened, dir: string, onProgress: (v: number) => void, signal: AbortSignal): Promise<Blob[]> {
  const worker = saveWorker();
  let settle: PromiseWithResolvers<Blob | undefined> | null = null;
  worker.onmessage = (e: MessageEvent<{ type: "written" | "closed" | "failed"; blob?: Blob; message?: string }>) => {
    if (e.data.type === "failed") settle?.reject(new CloudError(0, e.data.message)); else settle?.resolve(e.data.blob);
  };
  worker.onerror = () => settle?.reject(new CloudError(0, "The files couldn't be saved on this device."));
  const ask = (m: object, move: Transferable[] = []) => { settle = Promise.withResolvers(); worker.postMessage(m, move); return settle.promise; };

  const blobs: Blob[] = [];
  let id = "", got = 0, total = 0;
  const open = () => { id = crypto.randomUUID(); got = 0; worker.postMessage({ op: "open", id, dir }); };
  /** Closes every file that is complete, including empty ones. */
  const advance = async () => {
    while (blobs.length < o.files.length && got === o.files[blobs.length]!.size) {
      const blob = (await ask({ op: "close", id, dir }))!;
      const { type } = o.files[blobs.length]!;
      blobs.push(type ? blob.slice(0, blob.size, type) : blob);
      if (blobs.length < o.files.length) open();
    }
  };
  try {
    open();
    await advance();
    await download(f, o, async (data) => {
      for (let at = 0; at < data.length;) {
        const piece = data.slice(at, at + o.files[blobs.length]!.size - got);
        const n = piece.length;
        await ask({ op: "write", id, data: piece.buffer }, [piece.buffer]);
        at += n; got += n; total += n;
        onProgress(total / o.size);
        await advance();
      }
    }, signal);
    return blobs;
  } finally { worker.terminate(); }
}
