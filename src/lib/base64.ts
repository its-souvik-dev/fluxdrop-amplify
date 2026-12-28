export function encodeBytes(bytes: Uint8Array, urlSafe = false): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const out = btoa(s);
  return urlSafe ? out.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : out;
}

/** Accepts normal and URL-safe Base64, with or without padding, line breaks or a data: prefix. */
export function decodeBytes(text: string): Uint8Array<ArrayBuffer> {
  const clean = text.trim().replace(/^data:[^,]*;base64,/, "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  const bad = /[^A-Za-z0-9+/]/.exec(clean);
  if (bad) throw new Error(`“${String.fromCodePoint(clean.codePointAt(bad.index)!)}” can't appear in Base64.`);
  if (clean.length % 4 === 1) throw new Error("This Base64 is cut short. A character or more is missing.");
  return Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
}

/** Text if the bytes are valid UTF-8, otherwise null, so binary data is never shown garbled. */
export function asText(bytes: Uint8Array): string | null {
  try {
    const s = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    return /[\u0000-\u0008\u000e-\u001f]/.test(s) ? null : s;
  } catch { return null; }
}
