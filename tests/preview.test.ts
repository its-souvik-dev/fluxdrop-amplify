import { describe, expect, it } from "vitest";
import { cellStyle, columnName, columnOf, showCell } from "../src/lib/preview/cells";
import { previewKind, typed } from "../src/lib/preview/kind";
import { readText } from "../src/lib/preview/text";

describe("preview", () => {
  it("knows files by their ending, then by what they say they are", () => {
    expect(["a/b.PDF", "x.docx", "x.xlsx", "x.pptx", "x.csv", "x.svg", "x.ts", "x.doc", "x.zip"].map((n) => previewKind(n))).toEqual(["pdf", "word", "sheet", "slides", "table", "image", "text", "none", "none"]);
    expect([previewKind("x", "application/pdf"), previewKind("x", "video/mp4"), previewKind("x"), previewKind("constructor.toString")]).toEqual(["pdf", "video", "unknown", "unknown"]);
    expect(typed(new Blob(["x"]), "a.mp4").type).toBe("video/mp4");
  });
  it("reads text in the ways people save it", async () => {
    expect((await readText(new Blob(["সবাই 👋"])))!.text).toBe("সবাই 👋");
    expect((await readText(new Blob([new Uint8Array([0xff, 0xfe, 72, 0, 105, 0])])))!.text).toBe("Hi");
    expect((await readText(new Blob([new Uint8Array([99, 97, 102, 0xe9])])))!.text).toBe("café");
    expect(await readText(new Blob([new Uint8Array([1, 0, 2])]))).toBeNull();
    const long = (await readText(new Blob(["é".repeat(700_000) + "x"])))!;
    expect([long.cut, /\ufffd/.test(long.text)]).toEqual([true, false]);
  });
  it("shows spreadsheet cells the way Excel does", () => {
    expect([cellStyle(14), cellStyle(164, "yyyy\\-mm\\-dd hh:mm"), cellStyle(165, '[$₹-4009] #,##0.00'), cellStyle(166, '0 "days"'), cellStyle(10), cellStyle(167, "[Red]0.0"), cellStyle(168, "[h]:mm"), cellStyle(0)]).toEqual(["date", "datetime", null, null, "percent", null, "time", null]);
    expect(showCell("46384", "date", false, "en-GB")).toBe("28 Dec 2026");
    expect(showCell("1", "date", false, "en-GB")).toBe("1 Jan 1900");
    expect([showCell("0.125", "percent"), showCell("0.30000000000000004", null), showCell("abc", "date")]).toEqual(["12.5%", "0.3", "abc"]);
    expect([columnOf("A1"), columnOf("BC12"), columnName(0), columnName(54), columnName(701)]).toEqual([0, 54, "A", "BC", "ZZ"]);
  });
});
