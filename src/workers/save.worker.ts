/**
 * Writes incoming files straight to the browser's private storage as they arrive,
 * so a file can be larger than the device's memory. Falls back to memory for
 * smaller files where that storage is blocked, such as some private windows.
 */
type SyncHandle = { write(b: ArrayBuffer, o: { at: number }): number; flush(): void; close(): void; truncate(n: number): void };
type In = { op: "open" | "close" | "abort"; id: string; dir: string } | { op: "write"; id: string; data: ArrayBuffer };
type Sink = { at: number; handle?: SyncHandle; file?: FileSystemFileHandle; dir?: FileSystemDirectoryHandle; parts?: Blob[] };

const MEMORY_LIMIT = 500e6;
const sinks = new Map<string, Sink>();

async function handle(m: In) {
  if (m.op === "open") {
    const sink: Sink = { at: 0 };
    sinks.set(m.id, sink);
    try {
      const root = await navigator.storage.getDirectory();
      sink.dir = await (await root.getDirectoryHandle("received", { create: true })).getDirectoryHandle(m.dir, { create: true });
      sink.file = await sink.dir.getFileHandle(m.id, { create: true });
      sink.handle = await (sink.file as unknown as { createSyncAccessHandle(): Promise<SyncHandle> }).createSyncAccessHandle();
    } catch { sink.handle = undefined; sink.parts = []; }
    return;
  }
  const sink = sinks.get(m.id);
  if (!sink) return;
  if (m.op === "write") {
    const size = m.data.byteLength;
    if (sink.handle) {
      if (sink.handle.write(m.data, { at: sink.at }) !== size) throw new Error("full");
    } else {
      if (sink.at + size > MEMORY_LIMIT) throw new Error("memory");
      sink.parts!.push(new Blob([m.data]));
    }
    sink.at += size;
    self.postMessage({ id: m.id, type: "written", bytes: sink.at });
    return;
  }
  sinks.delete(m.id);
  if (sink.handle) { sink.handle.flush(); sink.handle.close(); }
  if (m.op === "abort") { await sink.dir?.removeEntry(m.id).catch(() => {}); return; }
  self.postMessage({ id: m.id, type: "closed", blob: sink.handle ? await sink.file!.getFile() : new Blob(sink.parts), bytes: sink.at });
}

// One at a time, in order: a write must never overtake the open before it.
let line = Promise.resolve();
self.onmessage = (e: MessageEvent<In>) => {
  line = line.then(() => handle(e.data)).catch(async (err) => {
    const s = sinks.get(e.data.id);
    sinks.delete(e.data.id);
    try { s?.handle?.close(); await s?.dir?.removeEntry(e.data.id); } catch { /* Already gone. */ }
    self.postMessage({ id: e.data.id, type: "failed", message: err instanceof Error && err.message === "memory" ? "This browser window can only receive files up to 500 MB. A normal, non-private window can take more." : "This device ran out of storage space." });
  });
};
