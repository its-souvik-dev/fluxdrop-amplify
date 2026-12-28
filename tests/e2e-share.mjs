import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { introducer, ok, start, suite } from "./helpers.mjs";

const PORT = 8787;
const [ctx, stop] = await Promise.all([start(4191, { bare: true }), introducer(PORT, "http://localhost:4191,http://localhost:4189")]);
const dir = await mkdtemp(join(tmpdir(), "fluxdrop-share-"));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const open = async (n, quiet) => { const p = await (await ctx.browser.newContext({ acceptDownloads: true })).newPage(); p.setDefaultTimeout(20000); if (!quiet) ctx.watch(p, n); return p; };
const a = await open("A"), b = await open("B"), c = await open("C", true);
const codeOf = async (p) => { await p.getByTestId("share-code").waitFor(); return p.getByTestId("share-code").getAttribute("data-code"); };
const receive = async (p, code) => { await p.goto("about:blank"); await p.goto(`${ctx.base}/drop/#receive`); await p.getByLabel("Six-digit code").fill(code); await p.getByRole("button", { name: "Find files" }).click(); };
const save = async (p, name) => { const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: `Save ${name}` }).click()]); return readFile(await d.path()); };
const big = randomBytes(30e6), small = Buffer.from("hello");
let code;

const failed = await suite("share", [
  ["uploads several files and gives a code", async () => {
    await writeFile(join(dir, "big.bin"), big); await writeFile(join(dir, "small.txt"), small); await writeFile(join(dir, "empty.txt"), "");
    await a.goto(`${ctx.base}/drop/`);
    await a.getByTestId("share-input").setInputFiles(["big.bin", "small.txt", "empty.txt"].map((f) => join(dir, f)));
    await a.getByLabel("Add a message").fill("Look at <b>this</b> 👋");
    await a.getByRole("button", { name: "Upload and get code" }).click();
    code = await codeOf(a);
  }],
  ["gives them back unchanged after the sender has gone", async () => {
    await a.goto("about:blank");
    await receive(b, code);
    ok(await b.getByTestId("found").innerText() === "3 files", "wrong list");
    await b.getByRole("button", { name: "Download" }).click();
    await b.getByTestId("arrived").waitFor();
    await b.getByRole("button", { name: "Preview small.txt" }).click();
    ok(await b.getByTestId("preview-text").textContent() === "hello", "preview is wrong");
    const [kept] = await Promise.all([b.waitForEvent("download"), b.getByTestId("preview").getByRole("button", { name: "Save", exact: true }).click()]);
    ok(kept.suggestedFilename() === "small.txt", "saved the wrong file");
    await b.getByRole("button", { name: "Close preview" }).click();
    ok(sha(await save(b, "big.bin")) === sha(big), "big file changed");
    ok((await save(b, "small.txt")).equals(small) && (await save(b, "empty.txt")).length === 0, "small files changed");
    ok(await b.getByTestId("message").textContent() === "Look at <b>this</b> 👋", "message changed");
    const [zip] = await Promise.all([b.waitForEvent("download"), b.getByRole("button", { name: "Save all as ZIP" }).click()]);
    ok((await readFile(await zip.path())).length > 30e6, "zip is short");
  }],
  ["hides everything behind a password", async () => {
    await a.goto(`${ctx.base}/drop/`);
    await a.getByLabel("Or send text").fill("top secret words");
    await a.getByLabel("Add a password").check();
    await a.getByLabel("Password", { exact: true }).fill("correct horse");
    let sent = "";
    a.on("request", (r) => { sent += r.postDataBuffer()?.toString("latin1") ?? ""; });
    await a.getByRole("button", { name: "Upload and get code" }).click();
    const locked = await codeOf(a);
    ok(sent.length > 200 && !/correct horse|top secret|message\.txt|"k"/.test(sent), "something readable was sent");
    await receive(b, locked);
    await b.getByLabel("Password", { exact: true }).fill("wrong"); await b.getByRole("button", { name: "Open", exact: true }).click();
    await b.getByText("That password doesn't open").waitFor();
    await b.getByLabel("Password", { exact: true }).fill("correct horse"); await b.getByRole("button", { name: "Open", exact: true }).click();
    await b.getByTestId("message").getByText("top secret words").waitFor();
  }],
  ["opens from the link, and stops working when deleted", async () => {
    const own = await codeOf(a);
    await c.goto(`${ctx.base}/drop/#get=${own}`);
    await c.getByText("These files have a password").waitFor();
    await a.getByRole("button", { name: "Delete it now" }).click();
    await a.getByRole("heading", { name: "Drop files to send" }).waitFor();
    await receive(c, own);
    await c.getByText("Nothing is stored under that code").waitFor();
  }],
  ["recovers from a dropped connection, and stops when asked", async () => {
    let dropped = 0;
    await c.route("**/data/*/2", (r) => (r.request().method() === "PUT" && !dropped++ ? r.abort() : r.continue()));
    await c.goto(`${ctx.base}/drop/#send`);
    await c.getByTestId("share-input").setInputFiles(join(dir, "big.bin"));
    await c.getByRole("button", { name: "Upload and get code" }).click();
    await codeOf(c); ok(dropped > 1, "nothing was dropped");
    await c.getByRole("button", { name: "Send something else" }).click();
    await c.unroute("**/data/*/2"); await c.route("**/data/**", async (r) => { await new Promise((x) => setTimeout(x, 3000)); await r.continue().catch(() => {}); });
    await c.getByTestId("share-input").setInputFiles(join(dir, "big.bin"));
    await c.getByRole("button", { name: "Upload and get code" }).click();
    await c.getByRole("button", { name: "Stop" }).click();
    await c.getByRole("button", { name: "Upload and get code" }).waitFor();
  }],
  ["tries again when a download goes quiet", async () => {
    await a.goto("about:blank"); await a.goto(`${ctx.base}/drop/`);
    await a.getByTestId("share-input").setInputFiles(join(dir, "big.bin"));
    await a.getByRole("button", { name: "Upload and get code" }).click();
    const own = await codeOf(a);
    let tries = 0;
    await b.route("**/data/*/2", (r) => (tries++ ? r.continue() : undefined));
    await receive(b, own);
    await b.getByRole("button", { name: "Download" }).click();
    await b.getByTestId("arrived").waitFor({ timeout: 30000 });
    await b.unroute("**/data/*/2");
    ok(tries === 2 && sha(await save(b, "big.bin")) === sha(big), "didn't recover");
  }],
  ["sends files chosen on the home page", async () => {
    await a.goto(ctx.base);
    await a.getByTestId("home-input").setInputFiles(join(dir, "small.txt"));
    await a.getByRole("button", { name: "Send with a code" }).click();
    await a.getByRole("heading", { name: "1 file" }).waitFor();
    await a.getByRole("button", { name: "Upload and get code" }).click();
    await codeOf(a);
    await a.getByRole("link", { name: "Privacy" }).first().click();
    ok(await a.getByTestId("others").textContent() === "1", "privacy page count is wrong");
  }],
], ctx);
stop();
process.exit(failed);
