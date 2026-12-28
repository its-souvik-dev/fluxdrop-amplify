import { PDFDocument } from "@cantoo/pdf-lib";
import { ok, start, suite } from "./helpers.mjs";

const ctx = await start(4187, { bare: true });
const context = await ctx.browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(15000);
page.on("pageerror", (e) => ctx.problems.push(e.message));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

process.exit(await suite("offline", [
  ["saves everything on request and reports no other sites", async () => {
    await page.goto(`${ctx.base}/privacy/`);
    ok(await page.getByTestId("others").textContent() === "0", "other sites contacted");
    await page.getByRole("button", { name: /Save every tool/ }).click();
    await page.getByTestId("offline-ready").waitFor();
  }],
  ["opens every page and runs tools with the network off", async () => {
    await context.setOffline(true);
    for (const p of ["/", "/tools/", "/how-it-works/", "/about/", "/privacy/", "/drop/"]) { await page.goto(ctx.base + p); await page.locator("h1").first().waitFor(); }
    await page.goto(`${ctx.base}/tools/convert-image/`);
    await page.getByTestId("tool-input").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
    await page.getByRole("radio", { name: "AVIF" }).click();
    const [d] = await Promise.all([page.waitForEvent("download"), page.getByTestId("save").click()]);
    ok(d.suggestedFilename().endsWith(".avif"), d.suggestedFilename());
    const doc = await PDFDocument.create(); doc.addPage();
    await page.goto(ctx.base);
    await page.getByTestId("home-input").setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) });
    await page.getByRole("button", { name: "Preview a.pdf" }).click();
    await page.locator("canvas[data-drawn]").waitFor();
    await page.goto(`${ctx.base}/drop/#nearby`);
    await page.waitForFunction(() => document.querySelector('[data-testid="copy-link"]')?.dataset.link);
    await page.goto(`${ctx.base}/nowhere/`); await page.getByText("There’s no page here").waitFor();
  }],
  ["refuses connections to other sites", async () => {
    await context.setOffline(false);
    await page.goto(ctx.base);
    ok(await page.evaluate(() => fetch("https://example.com", { mode: "no-cors" }).then(() => "allowed", () => "blocked")) === "blocked", "a request got out");
    ok(await page.evaluate(() => { const s = document.createElement("script"); s.textContent = "window.injected=1"; document.head.append(s); return window.injected; }) === undefined, "an injected script ran");
    const r = await page.goto(`${ctx.base}/about/`);
    ok(/frame-ancestors 'none'/.test(r.headers()["content-security-policy"] ?? ""), "saved pages have no security headers");
  }],
], ctx));
