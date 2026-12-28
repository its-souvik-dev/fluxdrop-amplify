import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

// Chrome logs this when a screen is shared with sound. Sound still works, and the microphone stays blocked on purpose.
const noise = /Permissions policy violation: microphone/;

/** Serves the built site on its own port so parallel runs don't collide. */
export async function start(port, { bare = false } = {}) {
  const server = spawn(process.execPath, ["scripts/serve.mjs"], { env: { ...process.env, PORT: String(port), ...(bare && { BARE: "1" }) }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((r) => server.stdout.once("data", r));
  const browser = await chromium.launch({ channel: "chrome", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--auto-accept-this-tab-capture"] });
  const base = `http://localhost:${port}`;
  const problems = [];
  const watch = (page, name) => {
    page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !noise.test(m.text())) problems.push(`${name}: ${m.text()}`); });
    page.on("request", (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(base) && !r.url().startsWith("http://localhost:8787/")) problems.push(`${name}: outside request ${r.url()}`); });
  };
  return { base, browser, problems, watch, stop: async () => { await browser.close(); server.kill(); } };
}

export async function suite(name, tests, ctx) {
  let failed = 0;
  for (const [title, fn] of tests) {
    const t = Date.now();
    try {
      await fn();
      if (ctx.problems.length) throw new Error(`Page problems:\n    ${[...new Set(ctx.problems.splice(0))].join("\n    ")}`);
      console.log(`  ok    ${name}: ${title} (${Date.now() - t} ms)`);
    } catch (e) { failed++; ctx.problems.length = 0; console.log(`  FAIL  ${name}: ${title}\n    ${String(e.message).slice(0, 900)}`); }
  }
  await ctx.stop();
  return failed;
}
export const ok = (v, m) => { if (!v) throw new Error(m); };

/** Pairs two pages the way people do, by passing the two codes. */
export async function pair(a, b, base, { wait = 0 } = {}) {
  await a.goto(`${base}/drop/#nearby`);
  const link = a.getByTestId("copy-link");
  const code = async (l) => { for (let i = 0; i < 100; i++) { const v = await l.getAttribute("data-link"); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } throw new Error("no code"); };
  const first = await code(link);
  await b.goto(first);
  await b.getByText("Now show this code back").waitFor();
  const second = await code(b.getByTestId("copy-link"));
  if (wait) await a.waitForTimeout(wait);
  await a.getByRole("button", { name: "Paste a code" }).click();
  await a.getByLabel("Code or link from the other device").fill(second);
  await a.getByRole("button", { name: "Connect", exact: true }).click();
  await Promise.all([a, b].map((p) => p.getByTestId("connected").waitFor({ timeout: 26000 })));
  return { first, second };
}

/** Runs the introducer on this computer. No Cloudflare account is involved. */
export async function introducer(port, origins, more = []) {
  if (port === 8787 && process.env.INTRODUCER_READY) return () => {};
  // Fresh storage each time, so an earlier run's files don't count towards the limits.
  const store = await mkdtemp(join(tmpdir(), "fluxdrop-store-"));
  const p = spawn("node_modules/.bin/wrangler", ["dev", "--port", String(port), "--inspector-port", String(port + 1000), "--persist-to", store, "--var", `ALLOWED_ORIGINS:${origins}`, ...more], { cwd: "introducer", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" }, detached: true });
  let log = "";
  p.stdout.on("data", (d) => { log += d; }); p.stderr.on("data", (d) => { log += d; });
  for (let i = 0; i < 150; i++) {
    if (await fetch(`http://localhost:${port}/`).then((r) => r.ok, () => false)) return () => process.kill(-p.pid);
    await new Promise((r) => setTimeout(r, 200));
  }
  process.kill(-p.pid);
  throw new Error(`The introducer didn't start:\n${log.slice(-1500)}`);
}
