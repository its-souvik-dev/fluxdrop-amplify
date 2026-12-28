// For a build without a sharing service (FLUXDROP_INTRODUCER= npm run build): codes must not appear anywhere.
import { readFile } from "node:fs/promises";
import { ok, start, suite } from "./helpers.mjs";
const ctx = await start(4190);
const p = await ctx.browser.newPage(); ctx.watch(p, "page");
process.exit(await suite("plain", [
  ["offers no codes and allows no other site", async () => {
    await p.goto(`${ctx.base}/drop/`);
    await p.waitForFunction(() => document.querySelector('[data-testid="copy-link"]')?.dataset.link);
    ok(!(await p.getByText("six-digit").count()) && !(await p.getByRole("tab").count()), "codes are offered");
    for (const u of ["/", "/privacy/", "/how-it-works/", "/about/"]) { await p.goto(ctx.base + u); ok(!/Cloudflare/.test(await p.locator("main").innerText()), `${u} mentions Cloudflare`); }
    for (const f of ["out/_headers", "out/index.html", "out/sw.js"]) { const t = await readFile(f, "utf8"); ok(t.includes("connect-src 'self' blob: data:;") && !t.includes("localhost"), `${f} allows another address`); }
  }],
], ctx));
