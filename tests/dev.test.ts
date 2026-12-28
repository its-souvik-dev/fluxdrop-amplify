import { describe, expect, it } from "vitest";
import { contrast, formats, readColour, toHex } from "@/lib/dev/color";
import { losesDigits, readData, writeData } from "@/lib/dev/convert";
import { readCron } from "@/lib/dev/cron";
import { makeId, readId } from "@/lib/dev/ids";
import { groups, readNumber, twos } from "@/lib/dev/number";
import { runRegex } from "@/lib/dev/regex";
import { ago, readTime } from "@/lib/dev/time";

describe("identifiers", () => {
  it("are well formed, different, and carry the right time", () => {
    const t = 1_750_000_000_123;
    expect(makeId("v4")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    for (const k of ["v7", "ulid"] as const) { expect(readId(makeId(k, t))?.time).toBe(t); expect(makeId(k, t) < makeId(k, t + 1)).toBe(true); }
    expect(makeId("nano")).toMatch(/^[\w-]{21}$/);
    expect(new Set(Array.from({ length: 5000 }, () => makeId("nano"))).size).toBe(5000);
    // Published examples: RFC 9562 for versions 1 and 7, and the ULID specification.
    expect(readId("C232AB00-9414-11EC-B3C8-9F6BDECED846")?.time).toBe(Date.parse("2022-02-22T19:22:22Z"));
    expect(readId("017F22E2-79B0-7CC3-98C4-DC0C0C07398F")?.time).toBe(Date.parse("2022-02-22T19:22:22Z"));
    expect(readId("01ARYZ6S41TSV4RRFFQ69G5FAV")?.time).toBe(1469918176385);
    expect(readId("hello")).toBeNull();
  });
});
describe("times", () => {
  it("reads every unit and written dates", () => {
    for (const [s, unit] of [["1700000000", "seconds"], ["1700000000000", "milliseconds"], ["1700000000000000", "microseconds"], ["1700000000000000000", "nanoseconds"]]) expect(readTime(s!)).toEqual({ ms: 1700000000000, unit });
    expect(readTime("0")?.ms).toBe(0); expect(readTime("-1")?.ms).toBe(-1000);
    expect(readTime("2023-11-14T22:13:20Z")).toEqual({ ms: 1700000000000 });
    expect(readTime("nope")).toBeNull();
    expect(ago(0, 7200_000)).toBe("2 hours ago"); expect(ago(86400_000, 0)).toBe("tomorrow");
  });
});
describe("numbers", () => {
  it("converts exactly at any size", () => {
    expect(readNumber("0xFF", 16)).toBe(255n); expect(readNumber("-1010 1010", 2)).toBe(-170n); expect(readNumber("12", 2)).toBeNull(); expect(readNumber("", 10)).toBeNull();
    const big = "123456789012345678901234567890"; expect(readNumber(readNumber(big, 10)!.toString(16), 16)!.toString()).toBe(big);
    expect(groups("1234567", 3, ",")).toBe("1,234,567"); expect(groups("-101010", 4, " ")).toBe("-10 1010");
    expect(twos(-1n, 8)).toBe("FF"); expect(twos(-129n, 8)).toBeNull(); expect(twos(255n, 8)).toBe("FF");
  });
});
describe("colours", () => {
  it("agree across formats", () => {
    expect(formats(readColour("#ff0000")!).map((f) => f[1])).toEqual(["#ff0000", "rgb(255 0 0)", "hsl(0 100% 50%)", "oklch(62.8% 0.258 29.2)"]);
    for (const c of ["#c9f568", "#111613", "#1d5fd1", "#808080", "#ffffff"]) for (const [, s] of formats(readColour(c)!)) {
      const x = readColour(c)!, y = readColour(s)!; for (const k of ["r", "g", "b"] as const) expect(Math.abs(x[k] - y[k])).toBeLessThan(3);
    }
    expect(toHex(readColour("rgba(0, 0, 0, 50%)")!)).toBe("#00000080"); expect(readColour("#12")).toBeNull(); expect(readColour("rgb(a b c)")).toBeNull();
    expect(contrast(readColour("#000")!, readColour("#fff")!)).toBeCloseTo(21, 5); expect(contrast(readColour("#767676")!, readColour("#fff")!)).toBeCloseTo(4.54, 2);
  });
});
describe("data", () => {
  it("moves between formats", () => {
    const v = readData("name: Asha\nage: 30\ntags: [a, b]", "yaml"); expect(v).toEqual({ name: "Asha", age: 30, tags: ["a", "b"] });
    expect(readData(writeData(v, "yaml"), "yaml")).toEqual(v);
    expect(readData('id,zip,note\n1,00501,"a, ""b"""\n2,+91,x', "csv")).toEqual([{ id: 1, zip: "00501", note: 'a, "b"' }, { id: 2, zip: "+91", note: "x" }]);
    expect(writeData([{ a: 1, b: { c: "x,y" } }, { a: -2, d: "=1+1" }], "csv")).toBe('a,b.c,d\n1,"x,y",\n-2,,"\'=1+1"');
    expect(() => readData("{a:1}", "json")).toThrow(/Line 1/); expect(() => readData("a: [1", "yaml")).toThrow(); expect(() => writeData([1], "csv")).toThrow(/list of objects/);
    expect(losesDigits('{"a": 90071992547409931}')).toBe(true); expect(losesDigits('{"a": "90071992547409931", "b": 10}')).toBe(false);
  });
  it("doesn't unfold a YAML bomb", () => { expect(() => readData(`a: &a [x,x,x,x,x,x,x,x,x]\n${"bcdefgh".split("").map((k, i) => `${k}: &${k} [${Array(9).fill(`*${"abcdefg"[i]}`)}]`).join("\n")}`, "yaml")).toThrow(); });
  it("writes types", () => {
    expect(writeData({ users: [{ id: 1, "first-name": "A" }, { id: 2, email: null }], ok: true, none: [] }, "ts")).toBe('export interface Root {\n  users: User[];\n  ok: boolean;\n  none: unknown[];\n}\n\nexport interface User {\n  id: number;\n  "first-name"?: string;\n  email?: null;\n}');
    expect(writeData([1, "a"], "ts")).toBe("export type Root = (number | string)[];");
  });
});
describe("schedules and patterns", () => {
  it("finds the next runs", () => {
    const r = readCron("30 9 * * 1-5", "Asia/Kolkata", 2, new Date("2026-01-02T12:00:00Z")); expect(r.says).toMatch(/09:30/);
    expect(r.next.map((t) => new Date(t).toISOString())).toEqual(["2026-01-05T04:00:00.000Z", "2026-01-06T04:00:00.000Z"]);
    expect(() => readCron("* * *", "UTC")).toThrow(/This has 3/); expect(() => readCron("99 * * * *", "UTC")).toThrow();
  });
  it("finds matches and groups", () => {
    const r = runRegex({ source: "(?<user>\\w+)@(\\w+)", flags: "g", text: "a@b c@d", swap: "$2" });
    expect(r.hits.map((h) => [h.at, h.text])).toEqual([[0, "a@b"], [4, "c@d"]]); expect(r.hits[0]!.groups).toEqual([["1", "a"], ["2", "b"], ["user", "a"]]); expect(r.swapped).toBe("b d");
    expect(runRegex({ source: "", flags: "g", text: "ab", swap: null }).hits).toHaveLength(3); expect(runRegex({ source: "a", flags: "", text: "aa", swap: "b" })).toMatchObject({ hits: [{ at: 0 }], swapped: "ba" });
  });
});
