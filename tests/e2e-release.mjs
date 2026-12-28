// What people see when a page's own styling can't be fetched, as can happen while a release goes out.
import { ok, start, suite } from "./helpers.mjs";

const ctx = await start(4194, { bare: true });
const visit = async (failures, path = "/") => {
  const context = await ctx.browser.newContext({ serviceWorkers: "block" }), page = await context.newPage();
  let pages = 0, bad = 0;
  page.on("pageerror", (e) => ctx.problems.push(e.message));
  page.on("request", (r) => { if (r.isNavigationRequest()) pages++; });
  await page.route("**/*.css", (r) => (bad++ < failures ? r.fulfill({ status: 404, contentType: "text/plain", body: "" }) : r.continue()));
  await page.goto(ctx.base + path).catch(() => {});
  return { page, pages: () => pages, close: () => context.close() };
};
const styled = (page) => page.waitForFunction(() => document.body && getComputedStyle(document.documentElement).visibility === "visible" && getComputedStyle(document.body).marginTop === "0px" && document.querySelector("h1"), null, { timeout: 12000 });

process.exit(await suite("release", [
  ["loads again when styling is missing, and keeps the whole address", async () => {
    await Promise.all([1, 2].map(async (n) => {
      const v = await visit(n, "/drop/#nearby"); await styled(v.page);
      ok(v.pages() === n + 1, `${v.pages()} loads for ${n} failures`); ok(v.page.url().endsWith("/drop/#nearby"), v.page.url());
      await v.page.waitForFunction(() => sessionStorage.getItem("fluxdrop-retry") === null); await v.close();
    }));
  }],
  ["doesn't load again when all is well", async () => { const v = await visit(0); await styled(v.page); await v.page.waitForTimeout(800); ok(v.pages() === 1, `${v.pages()} loads`); await v.close(); }],
  ["gives up after three tries and stays readable", async () => {
    const v = await visit(99); await v.page.waitForTimeout(9000);
    ok(v.pages() === 4, `${v.pages()} loads`);
    const s = await v.page.evaluate(() => ({ seen: getComputedStyle(document.documentElement).visibility, logo: document.querySelector("svg").getBoundingClientRect().width }));
    ok(s.seen === "visible" && s.logo < 40, JSON.stringify(s)); await v.close();
  }],
], ctx));
