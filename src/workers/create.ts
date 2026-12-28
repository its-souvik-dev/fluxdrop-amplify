// Each call must spell out its URL so the bundler can find and split the worker.
export const imageWorker = () => new Worker(new URL("./image.worker.ts", import.meta.url), { type: "module" });
export const pdfWorker = () => new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" });
export const zipWorker = () => new Worker(new URL("./zip.worker.ts", import.meta.url), { type: "module" });
export const hashWorker = () => new Worker(new URL("./hash.worker.ts", import.meta.url), { type: "module" });
export const cryptWorker = () => new Worker(new URL("./crypt.worker.ts", import.meta.url), { type: "module" });
export const saveWorker = () => new Worker(new URL("./save.worker.ts", import.meta.url), { type: "module" });
export const regexWorker = () => new Worker(new URL("./regex.worker.ts", import.meta.url), { type: "module" });
export const formatWorker = () => new Worker(new URL("./format.worker.ts", import.meta.url), { type: "module" });
