import Papa from "papaparse";
import { parseDocument, stringify } from "yaml";
import { formatJson } from "@/lib/format-json";

export type DataKind = "json" | "yaml" | "csv";
export type OutKind = DataKind | "ts";
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const isObject = (v: unknown): v is Record<string, Json> => !!v && typeof v === "object" && !Array.isArray(v);

export function readData(text: string, kind: DataKind): Json {
  if (kind === "json") {
    const r = formatJson(text, null);
    if (!r.ok) throw new Error(`Line ${r.line}, column ${r.column}. ${r.message}`);
    return JSON.parse(text.replace(/^\ufeff/, "")) as Json;
  }
  if (kind === "yaml") {
    const doc = parseDocument(text);
    const e = doc.errors[0];
    if (e) throw new Error(e.message.split("\n")[0]!.replace(/:$/, "."));
    // maxAliasCount stops a tiny file from unfolding into a huge one.
    return JSON.parse(JSON.stringify(doc.toJS({ maxAliasCount: 100 }) ?? null)) as Json;
  }
  const r = Papa.parse<Record<string, Json>>(text.trim(), { header: true, skipEmptyLines: true, dynamicTyping: (c) => typeof c === "string" });
  const e = r.errors.find((x) => x.type !== "Delimiter");
  if (e) throw new Error(`Row ${(e.row ?? 0) + 2}. ${e.message}.`);
  // Values that only look like numbers, such as phone numbers and postcodes, stay as they were written.
  const raw = Papa.parse<Record<string, string>>(text.trim(), { header: true, skipEmptyLines: true }).data;
  return r.data.map((row, i) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "number" && String(v) !== raw[i]![k] ? raw[i]![k]! : v])));
}

export function writeData(v: Json, kind: OutKind): string {
  if (kind === "json") return JSON.stringify(v, null, 2);
  if (kind === "yaml") return stringify(v, { lineWidth: 0 });
  if (kind === "ts") return toTypes(v);
  const rows = Array.isArray(v) ? v : [v];
  if (!rows.every(isObject)) throw new Error("A CSV needs a list of objects, such as [{\"name\": \"Asha\"}].");
  const flat = rows.map((r) => { const out: Record<string, Json> = {}; const walk = (o: Record<string, Json>, at: string) => { for (const [k, x] of Object.entries(o)) if (isObject(x) && Object.keys(x).length) walk(x, `${at}${k}.`); else out[at + k] = Array.isArray(x) || isObject(x) ? JSON.stringify(x) : x; }; walk(r, ""); return out; });
  // Spreadsheets run text that starts with these as a formula, so it's made plain text.
  return Papa.unparse(flat, { columns: [...new Set(flat.flatMap((r) => Object.keys(r)))], escapeFormulae: /^[=+@\t\r]|^-(?![\d.])/, newline: "\n" });
}

/** Numbers too long for JavaScript, which it would quietly round. */
export const losesDigits = (text: string) => (text.replace(/"(?:[^"\\]|\\.)*"/g, "").match(/(?<![\w.])-?\d{16,}(?![\w.])/g) ?? []).some((n) => String(BigInt(n)) !== String(Number(n)));

function toTypes(v: Json): string {
  const made = new Map<string, string>(), names = new Set<string>();
  const nameFor = (key: string) => {
    const base = (key.replace(/[^\p{L}\p{N}]+(.)?/gu, (_, c: string | undefined) => c?.toUpperCase() ?? "").replace(/^(\d)/, "_$1") || "Item").replace(/^./, (c) => c.toUpperCase());
    let n = base; for (let i = 2; names.has(n); i++) n = base + i;
    names.add(n); return n;
  };
  const one = (s: string) => (/(ss|us|is)$/i.test(s) ? s : s.replace(/ies$/i, "y").replace(/s$/i, ""));
  const typeOf = (all: Json[], key: string): string => {
    const out = new Set<string>(), objects = all.filter(isObject), lists = all.filter(Array.isArray) as Json[][];
    for (const x of all) if (x === null) out.add("null"); else if (typeof x !== "object") out.add(typeof x);
    if (lists.length) { const inner = lists.flat(); const t = inner.length ? typeOf(inner, one(key)) : "unknown"; out.add(t.includes(" ") ? `(${t})[]` : `${t}[]`); }
    if (objects.length) {
      const keys = [...new Set(objects.flatMap((o) => Object.keys(o)))];
      if (!keys.length) out.add("Record<string, unknown>");
      else {
        const slot = nameFor(key); made.set(slot, "");
        const body = `{\n${keys.map((k) => `  ${/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(k) ? k : JSON.stringify(k)}${objects.every((o) => Object.hasOwn(o, k)) ? "" : "?"}: ${typeOf(objects.filter((o) => Object.hasOwn(o, k)).map((o) => o[k]!), k)};`).join("\n")}\n}`;
        const same = [...made].find(([, b]) => b === body)?.[0];
        if (same) { made.delete(slot); names.delete(slot); out.add(same); } else { made.set(slot, body); out.add(slot); }
      }
    }
    return [...out].sort((a, b) => Number(a === "null") - Number(b === "null")).join(" | ") || "unknown";
  };
  const root = typeOf([v], "Root");
  const text = [...made].map(([n, b]) => `export interface ${n} ${b}`).join("\n\n");
  return root === "Root" ? text : `export type ${names.has("Root") ? "Data" : "Root"} = ${root};${text ? `\n\n${text}` : ""}`;
}
