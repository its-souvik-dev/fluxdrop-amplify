/** Whole numbers of any size, with 0x, 0b and 0o prefixes, spaces and underscores allowed. */
export function readNumber(text: string, base: number): bigint | null {
  let s = text.replace(/[\s_,]/g, "").toLowerCase();
  const minus = s.startsWith("-");
  if (minus) s = s.slice(1);
  const prefix = { 16: "0x", 2: "0b", 8: "0o" }[base];
  if (prefix && s.startsWith(prefix)) s = s.slice(2);
  if (!s || s.length > 4000) return null;
  let n = 0n;
  for (const c of s) { const d = parseInt(c, 36); if (Number.isNaN(d) || d >= base || !/[0-9a-z]/.test(c)) return null; n = n * BigInt(base) + BigInt(d); }
  return minus ? -n : n;
}
export function groups(s: string, size: number, by: string) { const m = s.startsWith("-") ? "-" : ""; return m + s.slice(m.length).replace(new RegExp(`\\B(?=(?:\\w{${size}})+$)`, "g"), by); }
/** How a computer stores it in the given number of bits, or null when it doesn't fit. */
export function twos(n: bigint, bits: number): string | null {
  const B = BigInt(bits);
  if (n < -(1n << (B - 1n)) || n >= 1n << B) return null;
  return BigInt.asUintN(bits, n).toString(16).toUpperCase().padStart(bits / 4, "0");
}
