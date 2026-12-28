/** Worker side of JobWorker. */
export function serve<P, R>(handler: (payload: P, progress: (value: number) => void) => Promise<R>) {
  self.onmessage = async (e: MessageEvent<{ id: number; payload: P }>) => {
    const { id, payload } = e.data;
    try {
      const result = await handler(payload, (value) => self.postMessage({ id, type: "progress", value }));
      self.postMessage({ id, type: "done", result });
    } catch (err) {
      self.postMessage({ id, type: "error", message: err instanceof Error && err.message ? err.message : "Something went wrong with this file." });
    }
  };
}
