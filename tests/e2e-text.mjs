import { readFile } from "node:fs/promises";
import { ok, pair, start, suite } from "./helpers.mjs";

const ctx = await start(4185);
const context = await ctx.browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
ctx.watch(page, "page");
page.setDefaultTimeout(12000);
const open = (slug) => page.goto(`${ctx.base}/tools/${slug}/`);
const text = (id) => page.getByTestId(id).first();
const download = async (b) => { const [d] = await Promise.all([page.waitForEvent("download"), b.click()]); return readFile(await d.path()); };

process.exit(await suite("text", [
  ["makes passwords", async () => {
    await open("password-generator");
    ok((await text("password").textContent()).split("-").length >= 6, "not six words");
    await page.getByRole("radio", { name: "Characters" }).click();
    ok((await text("password").textContent()).length === 20, "not 20 characters");
  }],
  ["judges passwords", async () => {
    await open("password-checker");
    const f = page.getByLabel("Password to check");
    await f.fill("Password123"); await page.getByText("Easy to guess", { exact: true }).waitFor();
    await f.fill("marble-otter-seventy-glacier-plum"); await page.getByText("Very hard to guess").waitFor();
  }],
  ["inspects links", async () => {
    await open("link-inspector");
    await page.getByLabel("Link to check").fill("http://paypal.com.evil.example/login?utm_source=a&id=4");
    ok(await text("verdict").textContent() === "Don’t open this", "not flagged");
    ok(await text("clean").textContent() === "http://paypal.com.evil.example/login?id=4", await text("clean").textContent());
  }],
  ["makes a QR code and reads it back", async () => {
    await open("qr-code");
    await page.getByRole("textbox", { name: "Link or text" }).fill("https://example.com/পথ?a=1");
    const png = await download(page.getByRole("button", { name: "Save PNG" }));
    await page.getByRole("radio", { name: "Read" }).click();
    await page.getByTestId("qr-input").setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: png });
    ok(await text("qr-text").textContent() === "https://example.com/পথ?a=1", await text("qr-text").textContent());
    await page.getByRole("button", { name: "Read another" }).click();
    await page.getByRole("button", { name: "Use camera" }).click();
    await page.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
    await page.getByRole("button", { name: "Stop camera" }).click();
  }],
  ["formats JSON and explains errors", async () => {
    await open("json-formatter");
    await page.getByLabel("Your JSON").fill('{"a":[1,2],"n":12345678901234567890}');
    ok((await page.getByLabel("Result").inputValue()).includes("12345678901234567890"), "number changed");
    await page.getByLabel("Your JSON").fill('{"a":1,}'); await page.getByText("Line 1, column 8.").waitFor();
  }],
  ["maps JSON, folds, finds and exports", async () => {
    await open("json-explorer");
    await page.locator('[data-node="customer"]').waitFor();
    const before = await page.locator("[data-node]").count();
    await page.locator('[data-node="customer"]').click();
    ok(await page.locator("[data-node]").count() === before - 1, "did not fold");
    await page.getByLabel("Find a key or value").fill("kolkata");
    await page.locator('[data-node="address"][data-hit]').waitFor();
    const svg = (await download(page.getByRole("button", { name: "SVG" }))).toString();
    ok(svg.startsWith("<svg") && !svg.includes("var(--") && svg.includes("Kolkata"), "bad SVG");
    ok((await download(page.getByRole("button", { name: "PNG" })))[1] === 0x50, "bad PNG");
    await page.getByRole("radio", { name: "Outline" }).click(); await page.getByRole("button", { name: /customer/ }).waitFor();
  }],
  ["compares by line, word and character", async () => {
    await open("diff-checker");
    await page.getByLabel("Original").fill("one\ntwo\nthree"); await page.getByLabel("Changed", { exact: true }).fill("one\nTwo\nthree\nfour");
    const sum = async (s) => page.getByTestId("diff-summary").filter({ hasText: s }).waitFor();
    await sum("2 lines added, 1 line removed");
    await page.getByLabel("Ignore capitals").click(); await sum("1 line added, 0 lines removed");
    await page.getByRole("radio", { name: "Character" }).click(); await sum("added");
    ok((await download(page.getByRole("button", { name: "Save patch" }))).toString().includes("+four"), "bad patch");
  }],
  ["encodes and decodes Base64, including files", async () => {
    await open("base64");
    ok(Buffer.from(await text("b64-out").inputValue(), "base64").toString() === "Hello, সবাই 👋", "bad text");
    await page.getByRole("button", { name: "Swap" }).click();
    ok(await text("b64-out").inputValue() === "Hello, সবাই 👋", "bad decode");
    await page.getByRole("radio", { name: "Encode" }).click();
    await page.getByTestId("b64-input").setInputFiles({ name: "f.bin", mimeType: "image/png", buffer: Buffer.from([1, 2, 255]) });
    await page.waitForFunction(() => document.querySelector('[data-testid="b64-out"]').value === "AQL/");
  }],
  ["reads and verifies a token", async () => {
    await open("jwt-decoder");
    await page.getByRole("button", { name: "Try a sample" }).click();
    await text("jwt-ok").waitFor();
    ok(/^Expires in/.test(await text("jwt-state").textContent()), await text("jwt-state").textContent());
    await page.getByLabel("Secret for HS256").fill("nope"); await page.getByText("doesn’t match").waitFor();
  }],
  ["turns a page into Markdown without running it", async () => {
    await open("web-to-text");
    const para = "A long enough paragraph about lamps, light and quiet rooms, with commas, to count as the main part. ".repeat(6);
    await page.getByTestId("html-input").setInputFiles({ name: "p.html", mimeType: "text/html", buffer: Buffer.from(`<title>Lamps</title><nav>MENU</nav><article><h1>Lamps</h1><p>${para}</p><p>${para}<a href="/more">More</a> <img src="https://tracker.invalid/x.png" alt="Lamp" onerror="window.hacked=1"></p><table><tr><th>A</th></tr><tr><td>1</td></tr></table></article><script>window.hacked=1</script>`) });
    const md = await text("page-text").textContent();
    ok(md.startsWith("# Lamps") && md.includes("[More](/more)") && !md.includes("MENU") && !md.includes("hacked"), md.slice(0, 200) + md.slice(-200));
    ok(await page.evaluate(() => window.hacked) === undefined, "script ran");
  }],
  ["keeps notes after a reload", async () => {
    await open("notepad");
    await page.getByRole("button", { name: /^(New|Private) note$/ }).last().click();
    const note = page.getByTestId("note");
    await note.click(); await page.keyboard.type("Shopping"); await page.keyboard.press("Enter"); await page.getByRole("button", { name: "Bulleted list" }).click(); await page.keyboard.type("milk");
    await page.waitForTimeout(600); await page.keyboard.type("!");
    ok(await note.locator("ul li").innerText() === "milk!", await note.innerHTML());
    await page.reload();
    await page.getByRole("button", { name: "Shopping", exact: true }).click();
    ok(await note.locator("ul li").innerText() === "milk!" && await note.locator("p").first().innerText() === "Shopping", "note lost");
  }],
  ["keeps notes written before the formatting tools", async () => {
    // What the old notepad saved: the text "# Plan\n- [x] done\n- [ ] next" in a plain field.
    const Y = await import("yjs"), d = new Y.Doc(); d.getText("t").insert(0, "# Plan\n\n- [x] done\n- [ ] next");
    await page.evaluate((data) => localStorage.setItem("fluxdrop-notes", JSON.stringify([{ id: "old", updated: 1, data }])), Buffer.from(Y.encodeStateAsUpdate(d)).toString("base64"));
    for (let i = 0; i < 2; i++) {
      await page.reload(); await page.getByRole("button", { name: "Plan", exact: true }).click();
      ok(await page.getByTestId("note").locator("h1").innerText() === "Plan" && await page.getByTestId("note").locator("li").count() === 2 && await page.getByTestId("note").locator('li[data-checked="true"] > div').innerText() === "done", await page.getByTestId("note").innerHTML());
      await page.waitForTimeout(600);
    }
  }],
], ctx));
