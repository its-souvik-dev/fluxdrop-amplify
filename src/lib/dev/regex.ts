export interface Hit { at: number; text: string; groups: [string, string | undefined][] }
export interface RegexJob { source: string; flags: string; text: string; swap: string | null }
export interface RegexResult { hits: Hit[]; more: boolean; swapped: string | null }
export const MAX_HITS = 1000;

export function runRegex({ source, flags, text, swap }: RegexJob): RegexResult {
  const all = new RegExp(source, flags.includes("g") ? flags : `${flags}g`), hits: Hit[] = [];
  let more = false;
  for (const m of text.matchAll(all)) {
    if (hits.length === MAX_HITS) { more = true; break; }
    const names = Object.entries(m.groups ?? {});
    hits.push({ at: m.index, text: m[0], groups: m.slice(1).map((v, i) => [String(i + 1), v] as [string, string | undefined]).concat(names) });
    if (!flags.includes("g")) break;
  }
  return { hits, more, swapped: swap === null ? null : text.replace(new RegExp(source, flags), swap) };
}
