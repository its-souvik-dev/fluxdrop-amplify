export interface Rgb { r: number; g: number; b: number; a: number }
const clamp = (n: number, max = 1) => Math.min(max, Math.max(0, n));
const trim = (n: number, d = 0) => String(Number(n.toFixed(d)));
const linear = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const encoded = (v: number) => 255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Reads hex, rgb(), hsl() and oklch(). Named colours are left to the browser. */
export function readColour(text: string): Rgb | null {
  const s = text.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s)?.[1];
  if (hex) {
    const h = hex.length < 6 ? [...hex].map((c) => c + c).join("") : hex, at = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return { r: at(0), g: at(2), b: at(4), a: h.length === 8 ? at(6) / 255 : 1 };
  }
  const m = /^(rgb|hsl|oklch)a?\(([^)]+)\)$/.exec(s);
  if (!m) return null;
  const parts = m[2]!.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4 || parts.some((p) => !/^[+-]?(\d+\.?\d*|\.\d+)(%|deg)?$/.test(p))) return null;
  const num = (i: number, whole: number) => (parts[i]!.endsWith("%") ? (parseFloat(parts[i]!) / 100) * whole : parseFloat(parts[i]!));
  const a = parts[3] ? clamp(num(3, 1)) : 1;
  if (m[1] === "rgb") return { r: clamp(num(0, 255), 255), g: clamp(num(1, 255), 255), b: clamp(num(2, 255), 255), a };
  if (m[1] === "hsl") {
    const h = ((num(0, 360) % 360) + 360) % 360, S = clamp(parseFloat(parts[1]!) / 100), L = clamp(parseFloat(parts[2]!) / 100), k = (n: number) => (n + h / 30) % 12, A = S * Math.min(L, 1 - L);
    const f = (n: number) => 255 * (L - A * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
    return { r: f(0), g: f(8), b: f(4), a };
  }
  const L = clamp(num(0, 1)), C = Math.max(0, num(1, 0.4)), H = (num(2, 360) * Math.PI) / 180, A = C * Math.cos(H), B = C * Math.sin(H);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, n = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, t = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return { r: encoded(4.0767416621 * l - 3.3077115913 * n + 0.2309699292 * t), g: encoded(-1.2684380046 * l + 2.6097574011 * n - 0.3413193965 * t), b: encoded(-0.0041960863 * l - 0.7034186147 * n + 1.707614701 * t), a };
}
export function toHsl({ r, g, b }: Rgb) {
  const [R, G, B] = [r / 255, g / 255, b / 255] as const, max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l };
}
export function toOklch(c: Rgb) {
  const [r, g, b] = [linear(c.r), linear(c.g), linear(c.b)] as const;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, C = Math.hypot(A, B);
  return { l: L, c: C, h: C < 0.0005 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}
export const toHex = (c: Rgb) => `#${[c.r, c.g, c.b, ...(c.a < 1 ? [c.a * 255] : [])].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
export function formats(c: Rgb): [string, string][] {
  const h = toHsl(c), o = toOklch(c), a = c.a < 1 ? ` / ${trim(c.a, 2)}` : "";
  return [["Hex", toHex(c)], ["RGB", `rgb(${trim(c.r)} ${trim(c.g)} ${trim(c.b)}${a})`], ["HSL", `hsl(${trim(h.h)} ${trim(h.s * 100)}% ${trim(h.l * 100)}%${a})`], ["OKLCH", `oklch(${trim(o.l * 100, 1)}% ${trim(o.c, 3)} ${trim(o.h, 1)}${a})`]];
}
/** Contrast as WCAG measures it, from 1 to 21. */
export function contrast(a: Rgb, b: Rgb) {
  // WCAG's own cut-off differs slightly from sRGB's, but never by enough to change a result.
  const light = (c: Rgb) => 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b), [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
