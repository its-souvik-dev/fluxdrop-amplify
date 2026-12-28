export type Unit = "seconds" | "milliseconds" | "microseconds" | "nanoseconds";

/** Reads a Unix time in any common unit, or a written date. */
export function readTime(text: string): { ms: number; unit?: Unit } | null {
  const s = text.trim();
  if (!s) return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const digits = s.replace(/^-|\..*$/g, "").length, n = Number(s);
    const [unit, ms]: [Unit, number] = digits <= 11 ? ["seconds", n * 1000] : digits <= 14 ? ["milliseconds", n] : digits <= 17 ? ["microseconds", n / 1000] : ["nanoseconds", n / 1e6];
    return Math.abs(ms) <= 8.64e15 ? { ms: Math.round(ms), unit } : null;
  }
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? null : { ms };
}

export function ago(ms: number, now = Date.now()): string {
  const f = new Intl.RelativeTimeFormat("en", { numeric: "auto" }), d = (ms - now) / 1000;
  for (const [unit, size] of [["year", 31557600], ["month", 2629800], ["day", 86400], ["hour", 3600], ["minute", 60]] as const) if (Math.abs(d) >= size) return f.format(Math.trunc(d / size), unit);
  return f.format(Math.trunc(d), "second");
}
export const inZone = (ms: number, timeZone?: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "long", timeZone }).format(ms);
