export type CellStyle = "date" | "time" | "datetime" | "percent" | null;

/** What an Excel number format is for, from its built-in number or its own code. */
export function cellStyle(id: number, code = ""): CellStyle {
  if (id >= 14 && id <= 17) return "date";
  if (id === 22) return "datetime";
  if ((id >= 18 && id <= 21) || (id >= 45 && id <= 47)) return "time";
  if (id === 9 || id === 10) return "percent";
  // Words in quotes, colours and currencies in brackets, and escaped letters aren't part of the pattern.
  const plain = code.replace(/"[^"]*"|\\.|_./g, "").replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, "").split(";")[0]!;
  if (/%/.test(plain)) return "percent";
  const day = /[dy]/i.test(plain), hour = /[hs]/i.test(plain);
  return day ? (hour ? "datetime" : "date") : hour ? "time" : /m/i.test(plain) ? "date" : null;
}

/** Excel counts days from the end of 1899, or from 1904 in files from older Macs. */
export function showCell(raw: string, style: CellStyle, from1904 = false, locale?: string): string {
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(n)) return raw;
  if (style === "percent") return `${Number((n * 100).toFixed(2))}%`;
  if (!style || n < 0 || n > 2_958_466) return String(Number(n.toPrecision(12)));
  const days = from1904 ? n + 1462 : n < 60 ? n + 1 : n;
  const date = new Date(Math.round((days - 25569) * 86400) * 1000);
  const opts: Intl.DateTimeFormatOptions = { timeZone: "UTC" };
  if (style !== "time") Object.assign(opts, { year: "numeric", month: "short", day: "numeric" });
  if (style !== "date") Object.assign(opts, { hour: "numeric", minute: "2-digit" });
  return new Intl.DateTimeFormat(locale, opts).format(date);
}

/** "BC12" is column 54, counting from 0. */
export const columnOf = (ref: string) => [.../^[A-Z]*/i.exec(ref)![0].toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export function columnName(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
