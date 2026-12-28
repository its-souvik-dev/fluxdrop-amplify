import { strFromU8, unzipSync } from "fflate";
import { cellStyle, columnOf, showCell, type CellStyle } from "./cells";

export const MAX_ROWS = 500;
export const MAX_COLS = 60;
const MAX_FILE = 40e6;
const MAX_UNPACKED = 200e6;
const BROKEN = "This file couldn't be opened. It may be damaged or have a password.";

/** Office files are ZIPs. This checks how big one gets before anything is unpacked, then takes only the parts asked for. */
export async function openOffice(blob: Blob, want: (path: string) => boolean): Promise<Record<string, Uint8Array>> {
  if (blob.size > MAX_FILE) throw new Error("This file is too large to preview. Files up to 40 MB can be shown.");
  let total = 0;
  let parts: Record<string, Uint8Array>;
  try {
    const data = new Uint8Array(await blob.arrayBuffer());
    unzipSync(data, { filter: (f) => { total += f.originalSize; return false; } });
    if (total > MAX_UNPACKED) parts = {};
    else parts = unzipSync(data, { filter: (f) => want(f.name) });
  } catch { throw new Error(BROKEN); }
  if (total > MAX_UNPACKED) throw new Error("This file unpacks to something too large to preview.");
  return parts;
}

const parse = (s: string) => {
  const d = new DOMParser().parseFromString(s, "text/xml");
  if (d.getElementsByTagName("parsererror").length) throw new Error(BROKEN);
  return d;
};
const all = (d: Document | Element, name: string) => Array.from(d.getElementsByTagNameNS("*", name));
const xml = (parts: Record<string, Uint8Array>, path: string) => (parts[path] ? parse(strFromU8(parts[path])) : null);
const relId = (e: Element) => e.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? e.getAttribute("r:id");
const links = (d: Document | null, folder: string) => new Map(d ? all(d, "Relationship").map((r) => {
  const t = r.getAttribute("Target") ?? "";
  return [r.getAttribute("Id"), t.startsWith("/") ? t.slice(1) : `${folder}/${t}`] as const;
}) : []);

export interface Sheet { name: string; rows: string[][]; cut: boolean }

export async function readWorkbook(blob: Blob): Promise<Sheet[]> {
  const parts = await openOffice(blob, (p) => /^xl\/(workbook\.xml|styles\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(p));
  const book = xml(parts, "xl/workbook.xml");
  if (!book) throw new Error(BROKEN);
  const rel = links(xml(parts, "xl/_rels/workbook.xml.rels"), "xl");
  const from1904 = /^(1|true)$/.test(all(book, "workbookPr")[0]?.getAttribute("date1904") ?? "");
  const styles = xml(parts, "xl/styles.xml");
  const codes = new Map(styles ? all(styles, "numFmt").map((f) => [f.getAttribute("numFmtId"), f.getAttribute("formatCode") ?? ""]) : []);
  const looks: CellStyle[] = styles ? all(all(styles, "cellXfs")[0] ?? styles, "xf").map((x) => cellStyle(Number(x.getAttribute("numFmtId")), codes.get(x.getAttribute("numFmtId")))) : [];
  const words = (e: Element) => all(e, "t").filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent).join("");
  const shared = parts["xl/sharedStrings.xml"] ? all(xml(parts, "xl/sharedStrings.xml")!, "si").map(words) : [];

  return all(book, "sheet").filter((s) => !/hidden/i.test(s.getAttribute("state") ?? "")).slice(0, 50).flatMap((s) => {
    const data = parts[rel.get(relId(s)) ?? ""];
    if (!data) return [];
    let text = strFromU8(data);
    // Long sheets are cut before they're parsed, which is the slow part.
    const starts = /<(\w+:)?row[\s>/]/g;
    let n = 0, m: RegExpExecArray | null, cut = false;
    while ((m = starts.exec(text))) if (++n > MAX_ROWS) { const p = m[1] ?? ""; text = `${text.slice(0, m.index)}</${p}sheetData></${p}worksheet>`; cut = true; break; }
    const rows: string[][] = [];
    for (const row of all(parse(text), "row")) {
      const at = Number(row.getAttribute("r") ?? rows.length + 1) - 1;
      if (at >= MAX_ROWS) { cut = true; break; }
      while (rows.length <= at) rows.push([]);
      const cells = rows[at]!;
      for (const c of all(row, "c")) {
        const ref = c.getAttribute("r");
        const col = ref ? columnOf(ref) : cells.length;
        if (col >= MAX_COLS) { cut = true; break; }
        const kind = c.getAttribute("t"), v = all(c, "v")[0]?.textContent ?? "";
        while (cells.length < col) cells.push("");
        cells[col] = kind === "s" ? shared[Number(v)] ?? "" : kind === "inlineStr" ? words(c) : kind === "b" ? (v === "1" ? "TRUE" : "FALSE") : kind === "str" || kind === "e" ? v : showCell(v, looks[Number(c.getAttribute("s") ?? 0)] ?? null, from1904);
      }
    }
    return [{ name: s.getAttribute("name") ?? "Sheet", rows, cut }];
  });
}

/** The words on each slide, in order. */
export async function readSlides(blob: Blob): Promise<string[][]> {
  const parts = await openOffice(blob, (p) => /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/[^/]+\.xml)$/.test(p));
  const deck = xml(parts, "ppt/presentation.xml");
  if (!deck) throw new Error(BROKEN);
  const rel = links(xml(parts, "ppt/_rels/presentation.xml.rels"), "ppt");
  return all(deck, "sldId").flatMap((s) => {
    const slide = xml(parts, rel.get(relId(s)) ?? "");
    return slide ? [all(slide, "p").map((p) => all(p, "t").map((t) => t.textContent).join("").trim()).filter(Boolean)] : [];
  });
}
