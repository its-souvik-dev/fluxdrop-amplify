import { PDFDocument } from "@cantoo/pdf-lib";
import { strToU8, zipSync } from "fflate";
import { ok, start, suite } from "./helpers.mjs";

const ctx = await start(4195, { bare: true });
const page = await (await ctx.browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 800 } })).newPage();
ctx.watch(page, "page");
page.setDefaultTimeout(12000);
const file = (name, buffer, mimeType = "") => ({ name, mimeType, buffer: Buffer.from(buffer) });
const zip = (parts) => zipSync(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, strToU8(v)])));
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const X = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const R = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
const T = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const types = (list) => `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${list}</Types>`;
const docx = zip({
  "[Content_Types].xml": types('<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'),
  "_rels/.rels": `<Relationships ${R}><Relationship Id="r1" Type="${T}/officeDocument" Target="word/document.xml"/></Relationships>`,
  "word/_rels/document.xml.rels": `<Relationships ${R}><Relationship Id="l1" Type="${T}/hyperlink" Target="https://example.com/a" TargetMode="External"/><Relationship Id="l2" Type="${T}/hyperlink" Target="javascript:window.hit=1" TargetMode="External"/></Relationships>`,
  "word/document.xml": `<w:document ${W}><w:body><w:p><w:r><w:rPr><w:b/><w:sz w:val="48"/></w:rPr><w:t>Rental agreement</w:t></w:r></w:p><w:p><w:hyperlink r:id="l1"><w:r><w:t>good link</w:t></w:r></w:hyperlink></w:p><w:p><w:hyperlink r:id="l2"><w:r><w:t>bad link</w:t></w:r></w:hyperlink></w:p><w:p><w:hyperlink w:anchor="get=123456"><w:r><w:t>hash link</w:t></w:r></w:hyperlink></w:p><w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`,
});
const xlsx = zip({
  "xl/workbook.xml": `<workbook ${X}><sheets><sheet name="Budget" sheetId="1" r:id="a"/><sheet name="Long" sheetId="2" r:id="b"/></sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": `<Relationships ${R}><Relationship Id="a" Target="worksheets/sheet1.xml"/><Relationship Id="b" Target="/xl/worksheets/sheet2.xml"/></Relationships>`,
  "xl/styles.xml": `<styleSheet ${X}><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
  "xl/sharedStrings.xml": `<sst ${X}><si><t>Rent &amp; bills</t></si></sst>`,
  "xl/worksheets/sheet1.xml": `<worksheet ${X}><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>1250.5</v></c></row><row r="3"><c r="B3" s="1"><v>46384</v></c></row></sheetData></worksheet>`,
  "xl/worksheets/sheet2.xml": `<worksheet ${X}><sheetData>${Array.from({ length: 3000 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>${i + 1}</v></c></row>`).join("")}</sheetData></worksheet>`,
});
const P = 'xmlns:p="p" xmlns:a="a" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const pptx = zip({
  "ppt/presentation.xml": `<p:presentation ${P}><p:sldIdLst><p:sldId r:id="b"/><p:sldId r:id="a"/></p:sldIdLst></p:presentation>`,
  "ppt/_rels/presentation.xml.rels": `<Relationships ${R}><Relationship Id="a" Target="slides/slide1.xml"/><Relationship Id="b" Target="slides/slide2.xml"/></Relationships>`,
  "ppt/slides/slide1.xml": `<p:sld ${P}><a:p><a:r><a:t>Second</a:t></a:r></a:p></p:sld>`,
  "ppt/slides/slide2.xml": `<p:sld ${P}><a:p><a:r><a:t>First </a:t></a:r><a:r><a:t>slide</a:t></a:r></a:p></p:sld>`,
});
const pdf = await (async () => { const d = await PDFDocument.create(); for (let i = 0; i < 40; i++) d.addPage([400, 560]).drawText(`Hello page ${i + 1}`, { x: 40, y: 480, size: 28 }); return d.save(); })();
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#c9f568"/></svg>';
const FILES = [file("lease.pdf", pdf), file("contract.docx", docx), file("budget.xlsx", xlsx), file("talk.pptx", pptx), file("people.csv", 'name,city\n"Das, Asha",Kolkata\n'), file("notes.txt", "Hello <b>there</b> 👋"), file("shape.svg", svg), file("old.zip", "PK"), file("mystery.xyz", Buffer.from([1, 0, 2])), file("broken.docx", "not a zip")];
const box = page.getByTestId("preview");
const show = async (name) => { await page.keyboard.press("Escape"); await box.waitFor({ state: "detached" }); await page.getByRole("button", { name: `Preview ${name}` }).click(); await box.waitFor(); };
const drawn = (n) => page.locator(`[data-page="${n}"] canvas[data-drawn]`).waitFor();

process.exit(await suite("preview", [
  ["shows a small picture of PDFs and images in the list", async () => {
    await page.goto(ctx.base);
    await page.getByTestId("home-input").setInputFiles(FILES);
    await page.getByRole("button", { name: "Preview lease.pdf" }).locator("img").waitFor();
    ok(await page.getByRole("button", { name: "Preview old.zip" }).count() === 0, "offers a preview of a ZIP");
    if (process.env.SHOTS) for (const n of ["lease.pdf", "contract.docx", "budget.xlsx", "talk.pptx", "notes.txt", "mystery.xyz"]) { await show(n); await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); }
    if (process.env.SHOTS) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOTS}/list.png` }); }
  }],
  ["opens a PDF, page by page, and makes it bigger", async () => {
    await show("lease.pdf"); await drawn(1);
    ok(await page.locator("canvas[data-drawn]").count() < 10, "drew far more pages than fit");
    const w = () => page.locator('[data-page="1"]').evaluate((e) => e.offsetWidth);
    const before = await w();
    await box.getByRole("button", { name: "Bigger" }).click(); await box.getByRole("button", { name: "Bigger" }).click();
    ok(Math.abs(await w() / before - 1.5) < 0.01, `grew ${await w() / before} times`);
    ok(await page.getByTestId("zoom").textContent() === "150%", "wrong size shown");
    await page.keyboard.press("0"); ok(await w() === before, "didn't go back");
    await box.getByRole("region").evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await drawn(40); await page.getByText("page 40 of 40").waitFor();
    ok((await page.locator('[data-page="40"]').textContent()).includes("Hello page 40"), "no words for screen readers");
  }],
  ["fills the whole screen and comes back", async () => {
    await box.getByRole("button", { name: "Full screen" }).click();
    await box.getByRole("button", { name: "Leave full screen" }).waitFor();
    const [bw, sw] = await box.evaluate((e) => [e.getBoundingClientRect().width, innerWidth]);
    ok(bw === sw, `${bw} of ${sw}`);
    await box.getByRole("button", { name: "Leave full screen" }).click();
    await box.getByRole("button", { name: "Full screen", exact: true }).waitFor();
  }],
  ["opens Word, and its links can't act on the page", async () => {
    await show("contract.docx");
    const doc = page.getByTestId("preview-word");
    await doc.getByText("Rental agreement").waitFor();
    ok(await doc.getByText("good link").evaluate((e) => e.closest("a").target) === "_blank", "link opens here");
    for (const t of ["bad link", "hash link"]) ok(await doc.getByText(t).evaluate((e) => !e.closest("a[href]")), `${t} still works`);
    const w = () => doc.evaluate((e) => e.getBoundingClientRect().width);
    const before = await w(); await page.keyboard.press("+"); ok(Math.abs(await w() / before - 1.25) < 0.02, "didn't grow");
  }],
  ["opens Excel, with dates and several sheets", async () => {
    await show("budget.xlsx");
    await box.getByRole("cell", { name: "Rent & bills" }).waitFor();
    await box.getByRole("cell", { name: "1250.5" }).waitFor(); await box.getByRole("cell", { name: /28.*2026/ }).waitFor();
    await box.getByRole("radio", { name: "Long" }).click();
    await box.getByRole("cell", { name: "500", exact: true }).waitFor();
    ok(await box.getByRole("cell", { name: "501", exact: true }).count() === 0, "didn't stop at 500 rows");
    await box.getByText("showing the first 500 rows").waitFor();
  }],
  ["opens slides, tables, text and pictures, and steps between them", async () => {
    await show("talk.pptx");
    ok(/First slide[\s\S]*Second/.test(await box.locator("ol").textContent()), "slides out of order");
    await page.keyboard.press("ArrowRight"); await box.getByRole("cell", { name: "Das, Asha" }).waitFor();
    await page.keyboard.press("ArrowRight"); ok(await page.getByTestId("preview-text").textContent() === "Hello <b>there</b> 👋", "text changed");
    await box.getByRole("button", { name: "Next file" }).click(); await page.getByTestId("preview-image").waitFor(); await box.getByText("300 × 200").waitFor();
  }],
  ["says so when it can't", async () => {
    await show("mystery.xyz"); await page.getByTestId("no-preview").waitFor();
    await show("broken.docx"); await page.getByText("couldn’t be opened").waitFor();
    ok(await box.getByRole("button", { name: "Save" }).count() === 0, "offers to save this person's own file");
    await page.keyboard.press("Escape"); await box.waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Preview broken.docx", null, { timeout: 3000 }).catch(() => { throw new Error("lost the place in the list"); });
  }],
  ["shows what's inside a ZIP, and a tool's result before saving", async () => {
    await page.goto(`${ctx.base}/tools/zip/`);
    await page.getByTestId("tool-input").setInputFiles([file("in.zip", zipSync({ "docs/a.txt": strToU8("inside"), "b.txt": strToU8("two") }), "application/zip")]);
    await page.getByRole("button", { name: "Preview docs/a.txt" }).click();
    ok(await page.getByTestId("preview-text").textContent() === "inside", "wrong file");
    const [d] = await Promise.all([page.waitForEvent("download"), box.getByRole("button", { name: "Save" }).click()]); ok(d.suggestedFilename() === "a.txt", d.suggestedFilename());
    await page.goto(`${ctx.base}/tools/merge-pdf/`);
    await page.getByTestId("tool-input").setInputFiles([file("1.pdf", pdf, "application/pdf"), file("2.pdf", pdf, "application/pdf")]);
    await page.getByRole("button", { name: "Preview", exact: true }).click(); await page.getByText("page 1 of 80").waitFor();
  }],
  ["fits a phone", async () => {
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto(ctx.base);
    await page.getByTestId("home-input").setInputFiles(FILES);
    for (const n of ["lease.pdf", "contract.docx", "shape.svg"]) {
      await show(n);
      await (n === "lease.pdf" ? drawn(1) : (n === "contract.docx" ? page.getByTestId("preview-word").getByText("Rental agreement") : page.getByTestId("preview-image")).waitFor());
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/phone-${n}.png` });
      const [has, needs] = await box.getByRole("region").evaluate((e) => [e.clientWidth, e.scrollWidth]);
      ok(needs <= has, `${n} is ${needs} wide in ${has}`);
      ok(await box.evaluate((e) => e.scrollWidth <= innerWidth), "the bar is too wide");
    }
  }],
], ctx));
