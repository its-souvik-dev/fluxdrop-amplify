export const MAX_TEXT = 1_000_000;

/** Reads the start of a file as text, or gives nothing if it isn't text. */
export async function readText(blob: Blob): Promise<{ text: string; cut: boolean } | null> {
  const bytes = new Uint8Array(await blob.slice(0, MAX_TEXT).arrayBuffer());
  const cut = blob.size > MAX_TEXT;
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : null;
  if (wide) return { text: new TextDecoder(wide).decode(bytes), cut };
  if (bytes.subarray(0, 8192).includes(0)) return null;
  // Streaming lets a character split by the limit pass. Older files that aren't UTF-8 are nearly always Windows-1252.
  try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: cut }), cut }; } catch { return { text: new TextDecoder("windows-1252").decode(bytes), cut }; }
}
