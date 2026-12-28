import { WORDS } from "@/constants/words";

/** Even odds for every value: numbers that would skew the result are thrown away. */
export function randomInt(max: number): number {
  const limit = Math.floor(2 ** 32 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0]! >= limit);
  return buf[0]! % max;
}

export const SETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?",
};
export type SetName = keyof typeof SETS;

const clear = (s: string) => s.replace(/[Il1O0o|]/g, "");

export function makePassword(length: number, sets: SetName[], easyToRead: boolean): { value: string; bits: number } {
  const pools = sets.map((s) => (easyToRead ? clear(SETS[s]) : SETS[s]));
  const all = pools.join("");
  if (!all) return { value: "", bits: 0 };
  let value: string;
  do value = Array.from({ length }, () => all[randomInt(all.length)]).join("");
  while (length >= pools.length && !pools.every((p) => [...value].some((c) => p.includes(c))));
  return { value, bits: length * Math.log2(all.length) };
}

export function makePassphrase(count: number, separator: string, capitals: boolean, number: boolean): { value: string; bits: number } {
  const words = Array.from({ length: count }, () => WORDS[randomInt(WORDS.length)]!);
  const cased = capitals ? words.map((w) => w[0]!.toUpperCase() + w.slice(1)) : words;
  let bits = count * Math.log2(WORDS.length);
  if (number) {
    cased[randomInt(count)] += String(randomInt(10));
    bits += Math.log2(10 * count);
  }
  return { value: cased.join(separator), bits };
}
