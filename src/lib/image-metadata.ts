/** Reads and removes private details from JPEG, PNG and WebP files without re-encoding the picture. */

export type MetaFormat = "jpeg" | "png" | "webp";
export interface MetaReport {
  format: MetaFormat | null;
  location: { lat: number; lon: number } | null;
  items: { label: string; value: string }[];
  /** Bytes of metadata that would be removed. */
  bytes: number;
  orientation: number;
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

export function detect(b: Uint8Array): MetaFormat | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 8 && ascii(b, 0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (b.length > 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  return null;
}

type Part = { start: number; end: number; keep: boolean; exif?: Uint8Array; label?: string };

function jpegParts(b: Uint8Array): Part[] {
  const parts: Part[] = [{ start: 0, end: 2, keep: true }];
  let p = 2;
  while (p + 4 <= b.length) {
    if (b[p] !== 0xff) throw new Error("This JPEG is damaged, so its details can't be removed safely.");
    const marker = b[p + 1]!;
    if (marker === 0xff) { p++; continue; }
    if (marker === 0xd9) break;
    const end = p + 2 + ((b[p + 2]! << 8) | b[p + 3]!);
    if (end > b.length || end < p + 4) throw new Error("This JPEG is damaged, so its details can't be removed safely.");
    const id = ascii(b, p + 4, Math.min(12, end - p - 4));
    let keep = true;
    let exif: Uint8Array | undefined;
    let label: string | undefined;
    if (marker === 0xe1 && id.startsWith("Exif\0\0")) { keep = false; exif = b.subarray(p + 10, end); }
    else if (marker === 0xe1) { keep = false; label = "Editing history (XMP)"; }
    else if (marker === 0xe2) { keep = id.startsWith("ICC_PROFILE"); if (!keep) label = "Embedded extra images"; }
    else if (marker === 0xed) { keep = false; label = "Caption and credits (IPTC)"; }
    else if (marker === 0xfe) { keep = false; label = "Comment"; }
    else if (marker >= 0xe3 && marker <= 0xef && marker !== 0xee) { keep = false; label = "Camera maker data"; }
    parts.push({ start: p, end, keep, exif, label });
    p = end;
    if (marker === 0xda) {
      // Picture data runs until the next real marker (not a stuffed 00 or a restart).
      while (p + 1 < b.length && !(b[p] === 0xff && b[p + 1] !== 0 && b[p + 1] !== 0xff && !(b[p + 1]! >= 0xd0 && b[p + 1]! <= 0xd7))) p++;
      if (p + 1 >= b.length) p = b.length;
      parts.push({ start: end, end: p, keep: true });
    }
  }
  if (p + 1 < b.length) {
    parts.push({ start: p, end: p + 2, keep: true });
    // Phones append whole extra pictures or videos here, each with its own location.
    if (p + 2 < b.length) parts.push({ start: p + 2, end: b.length, keep: false, label: "Data hidden after the picture" });
  }
  return parts;
}

function pngParts(b: Uint8Array): Part[] {
  const parts: Part[] = [{ start: 0, end: 8, keep: true }];
  const names: Record<string, string> = { tEXt: "Text note", zTXt: "Text note", iTXt: "Text note", tIME: "Last edited time" };
  let p = 8;
  while (p + 12 <= b.length) {
    const end = p + 12 + view(b).getUint32(p);
    const type = ascii(b, p + 4, 4);
    if (end > b.length) throw new Error("This PNG is damaged, so its details can't be removed safely.");
    const exif = type === "eXIf" ? b.subarray(p + 8, end - 4) : undefined;
    // An unlisted optional chunk could hold anything, so only known picture chunks stay.
    const known = /^(IHDR|PLTE|IDAT|IEND|tRNS|cHRM|gAMA|iCCP|sBIT|sRGB|cICP|mDCV|cLLI|bKGD|hIST|pHYs|sPLT|acTL|fcTL|fdAT)$/.test(type);
    parts.push({ start: p, end, keep: known, exif, label: known || exif ? undefined : names[type] ?? "App data" });
    p = end;
    if (type === "IEND") break;
  }
  if (p < b.length) parts.push({ start: p, end: b.length, keep: false, label: "Data hidden after the picture" });
  return parts;
}

function webpParts(b: Uint8Array): Part[] {
  const parts: Part[] = [{ start: 0, end: 12, keep: true }];
  const riffEnd = Math.min(b.length, 8 + view(b).getUint32(4, true));
  let p = 12;
  while (p + 8 <= riffEnd) {
    const size = view(b).getUint32(p + 4, true);
    const end = Math.min(p + 8 + size + (size & 1), b.length);
    const type = ascii(b, p, 4);
    const known = /^(VP8 |VP8L|VP8X|ALPH|ANIM|ANMF|ICCP)$/.test(type);
    let exif: Uint8Array | undefined;
    if (type === "EXIF") {
      const at = ascii(b, p + 8, 6) === "Exif\0\0" ? p + 14 : p + 8;
      exif = b.subarray(at, end);
    }
    parts.push({ start: p, end, keep: known, exif, label: known || exif ? undefined : type === "XMP " ? "Editing history (XMP)" : "App data" });
    p = end;
  }
  if (p < b.length) parts.push({ start: p, end: b.length, keep: false, label: "Data hidden after the picture" });
  return parts;
}

const partsOf = (b: Uint8Array, f: MetaFormat) => (f === "jpeg" ? jpegParts(b) : f === "png" ? pngParts(b) : webpParts(b));

const TAGS: Record<number, string> = {
  0x010f: "Camera maker", 0x0110: "Camera model", 0x0131: "Software", 0x013b: "Artist", 0x8298: "Copyright",
  0x9003: "Taken", 0x0132: "Last edited", 0xa434: "Lens", 0xa430: "Camera owner", 0xa431: "Camera serial number", 0x010e: "Description",
};

function readExif(t: Uint8Array, out: MetaReport) {
  if (t.length < 8) return;
  const le = t[0] === 0x49;
  const v = view(t);
  const u16 = (o: number) => v.getUint16(o, le);
  const u32 = (o: number) => v.getUint32(o, le);
  const gps: Record<number, string | number[]> = {};
  const seen = new Set<number>();
  const walk = (at: number, isGps: boolean) => {
    if (!at || at + 2 > t.length || seen.has(at)) return;
    seen.add(at);
    const n = u16(at);
    for (let i = 0; i < n; i++) {
      const e = at + 2 + i * 12;
      if (e + 12 > t.length) return;
      const tag = u16(e);
      const type = u16(e + 2);
      const count = u32(e + 4);
      if (tag === 0x8769) { walk(u32(e + 8), false); continue; }
      if (tag === 0x8825) { walk(u32(e + 8), true); continue; }
      if (tag === 0x0112 && !isGps) { out.orientation = u16(e + 8); continue; }
      if (type === 2) {
        const o = count > 4 ? u32(e + 8) : e + 8;
        if (count > 4096 || o + count > t.length) continue;
        const s = new TextDecoder().decode(t.subarray(o, o + count)).replace(/\0[\s\S]*$/, "").trim();
        if (isGps) gps[tag] = s;
        else if (TAGS[tag] && s) out.items.push({ label: TAGS[tag], value: s });
      } else if (isGps && type === 5 && count === 3) {
        const o = u32(e + 8);
        if (o + 24 > t.length) continue;
        gps[tag] = [0, 8, 16].map((k) => u32(o + k) / (u32(o + k + 4) || 1));
      }
    }
  };
  walk(u32(4), false);
  const deg = (d: string | number[] | undefined, ref: string | number[] | undefined, neg: string) =>
    Array.isArray(d) ? (d[0]! + d[1]! / 60 + d[2]! / 3600) * (ref === neg ? -1 : 1) : null;
  const lat = deg(gps[2], gps[1], "S");
  const lon = deg(gps[4], gps[3], "W");
  if (lat !== null && lon !== null && (lat || lon)) out.location = { lat, lon };
}

export function inspect(b: Uint8Array): MetaReport {
  const out: MetaReport = { format: detect(b), location: null, items: [], bytes: 0, orientation: 1 };
  if (!out.format) return out;
  for (const part of partsOf(b, out.format)) {
    if (part.keep) continue;
    out.bytes += part.end - part.start;
    if (part.exif) {
      try { readExif(part.exif, out); } catch { /* Unreadable details still get removed. */ }
    }
    if (part.label && !out.items.some((i) => i.label === part.label)) out.items.push({ label: part.label, value: "Present" });
  }
  return out;
}

/** A minimal EXIF block holding nothing but which way up the photo goes. */
function orientationOnly(o: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8,
    0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0,
  ]);
}

export function strip(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const format = detect(b);
  if (!format) throw new Error("This tool works with JPEG, PNG and WebP photos.");
  const { orientation } = inspect(b);
  const out: Uint8Array[] = partsOf(b, format).filter((p) => p.keep).map((p) => b.subarray(p.start, p.end));
  if (format === "jpeg" && orientation > 1 && orientation <= 8) out.splice(1, 0, orientationOnly(orientation));
  const total = out.reduce((n, p) => n + p.length, 0);
  const res = new Uint8Array(total);
  let at = 0;
  for (const p of out) { res.set(p, at); at += p.length; }
  if (format === "webp") {
    view(res).setUint32(4, total - 8, true);
    if (ascii(res, 12, 4) === "VP8X") res[20] = res[20]! & ~0x0c;
  }
  return res;
}
