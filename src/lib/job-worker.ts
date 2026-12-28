export type JobMessage<R> =
  | { id: number; type: "progress"; value: number }
  | { id: number; type: "done"; result: R }
  | { id: number; type: "error"; message: string };

/** Runs jobs on a worker one at a time per call. dispose() stops everything and frees memory. */
export class JobWorker<P, R> {
  private worker: Worker | null = null;
  private next = 0;
  private pending = new Map<number, { resolve: (r: R) => void; reject: (e: Error) => void; onProgress?: (v: number) => void }>();

  constructor(private create: () => Worker) {}

  run(payload: P, onProgress?: (value: number) => void): Promise<R> {
    const worker = (this.worker ??= this.start());
    const id = ++this.next;
    return new Promise<R>((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress });
      worker.postMessage({ id, payload });
    });
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.failAll(new DOMException("Cancelled", "AbortError"));
  }

  private start() {
    const w = this.create();
    w.onmessage = (e: MessageEvent<JobMessage<R>>) => {
      const job = this.pending.get(e.data.id);
      if (!job) return;
      if (e.data.type === "progress") return job.onProgress?.(e.data.value);
      this.pending.delete(e.data.id);
      if (e.data.type === "done") job.resolve(e.data.result);
      else job.reject(new Error(e.data.message));
    };
    w.onerror = () => {
      w.terminate();
      this.worker = null;
      this.failAll(new Error("The tool stopped unexpectedly. The file may be too large for this device's memory."));
    };
    return w;
  }

  private failAll(e: Error) {
    for (const job of this.pending.values()) job.reject(e);
    this.pending.clear();
  }
}

export const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";
export const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong with this file.");
