/** Turns "1-3, 8" into zero-based page numbers, or explains what's wrong. */
export function parseRanges(text: string, count: number): { pages: number[]; error?: string } {
  const pages: number[] = [];
  for (const raw of text.split(",")) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^(\d+)(?:\s*[-–]\s*(\d+)?)?$/.exec(part);
    if (!m) return { pages: [], error: `“${part}” isn't a page or range. Try 1-3, 8.` };
    const from = Number(m[1]);
    const to = /[-–]/.test(part) ? Number(m[2] ?? count) : from;
    if (from < 1 || to < 1 || from > count || to > count) return { pages: [], error: `This PDF has pages 1 to ${count}.` };
    const step = from <= to ? 1 : -1;
    for (let p = from; p !== to + step; p += step) if (!pages.includes(p - 1)) pages.push(p - 1);
  }
  return { pages };
}

export function formatRanges(pages: number[]): string {
  const s = [...pages].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const from = s[i]!;
    while (s[i + 1] === s[i]! + 1) i++;
    out.push(from === s[i] ? `${from + 1}` : `${from + 1}-${s[i]! + 1}`);
  }
  return out.join(", ");
}
