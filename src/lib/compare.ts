import { diffLines, diffWordsWithSpace } from "diff";

export type Line = { kind: "same" | "add" | "del"; a?: number; b?: number; parts: { text: string; hot: boolean }[] };
const split = (s: string) => { const l = s.split("\n"); if (l.at(-1) === "") l.pop(); return l; };

export function compare(a: string, b: string, ignoreSpace: boolean, ignoreCase = false): Line[] | null {
  // The library's types leave out ignoreCase, though it works; the tests cover it.
  const changes = diffLines(a, b, { ignoreWhitespace: ignoreSpace, ignoreCase, timeout: 1500, stripTrailingCr: true, ignoreNewlineAtEof: true } as { timeout: number });
  if (!changes) return null;
  const out: Line[] = [];
  let na = 1;
  let nb = 1;
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i]!;
    const next = changes[i + 1];
    const lines = split(c.value);
    if (c.removed && next?.added) {
      const adds = split(next.value);
      const pairs = lines.map((l, k) => (k < adds.length && l.length + adds[k]!.length < 4000 ? diffWordsWithSpace(l, adds[k]!) : null));
      lines.forEach((l, k) => out.push({ kind: "del", a: na++, parts: pairs[k]?.filter((p) => !p.added).map((p) => ({ text: p.value, hot: p.removed })) ?? [{ text: l, hot: false }] }));
      adds.forEach((l, k) => out.push({ kind: "add", b: nb++, parts: pairs[k]?.filter((p) => !p.removed).map((p) => ({ text: p.value, hot: p.added })) ?? [{ text: l, hot: false }] }));
      i++;
      continue;
    }
    for (const l of lines) {
      const parts = [{ text: l, hot: false }];
      if (c.added) out.push({ kind: "add", b: nb++, parts });
      else if (c.removed) out.push({ kind: "del", a: na++, parts });
      else out.push({ kind: "same", a: na++, b: nb++, parts });
    }
  }
  return out;
}
