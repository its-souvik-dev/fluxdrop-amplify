import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ok, pair, start, suite } from "./helpers.mjs";

const ctx = await start(4181);
const dir = await mkdtemp(join(tmpdir(), "fluxdrop-"));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const open = async (n) => { const c = await ctx.browser.newContext({ acceptDownloads: true }); const p = await c.newPage(); ctx.watch(p, n); return p; };
const a = await open("A");
const b = await open("B");

process.exit(await suite("transfer", [
  ["pairs with two codes and shows matching words", async () => {
    const { first, second } = await pair(a, b, ctx.base);
    console.log(`        code links: ${first.length} and ${second.length} characters`);
    const [x, y] = await Promise.all([a, b].map((p) => p.getByTestId("phrase").textContent()));
    ok(x && x === y && x.split(" ").length === 3, `phrases differ: ${x} / ${y}`);
  }],
  ["sends files after asking, and they arrive unchanged", async () => {
    const big = randomBytes(60e6);
    await writeFile(join(dir, "big.bin"), big);
    await writeFile(join(dir, "empty.txt"), "");
    await a.getByTestId("send-input").setInputFiles([join(dir, "big.bin"), join(dir, "empty.txt")]);
    await b.getByText("wants to send 2 files").waitFor();
    ok(await b.locator('[data-way="in"]').count() === 0, "started before being accepted");
    const t = Date.now();
    await b.getByRole("button", { name: "Accept", exact: true }).click();
    await b.locator('[data-way="in"][data-state="done"]').nth(1).waitFor({ timeout: 40000 });
    console.log(`        60 MB in ${Date.now() - t} ms`);
    const [d] = await Promise.all([b.waitForEvent("download"), b.getByRole("button", { name: "Save big.bin" }).click()]);
    ok(sha(await readFile(await d.path())) === sha(big), "file changed on the way");
    await a.locator('[data-way="out"][data-state="done"]').nth(1).waitFor();
    await b.getByRole("button", { name: "Preview empty.txt" }).click();
    await b.getByText("This file is empty.").waitFor();
    await b.getByRole("button", { name: "Close preview" }).click();
  }],
  ["declines and cancels cleanly", async () => {
    await b.getByTestId("send-input").setInputFiles(join(dir, "empty.txt"));
    await a.getByRole("button", { name: "Decline" }).click();
    await b.getByText("Declined").waitFor();
    await writeFile(join(dir, "huge.bin"), Buffer.alloc(300e6, 7));
    await a.getByTestId("send-input").setInputFiles(join(dir, "huge.bin"));
    await b.getByRole("button", { name: "Accept", exact: true }).click();
    await b.getByRole("button", { name: "Cancel huge.bin" }).click();
    await a.getByText("Cancelled").waitFor();
    await b.getByTestId("send-input").setInputFiles(join(dir, "empty.txt"));
    await a.getByRole("button", { name: "Accept", exact: true }).click();
    await a.locator('[data-way="in"][data-state="done"]').waitFor();
  }],
  ["sends text exactly", async () => {
    const text = `<b>not bold</b>\nসবাই ভালো 👋 ${"x".repeat(30000)}`;
    await a.getByLabel("Send text or a link").fill(text);
    await a.getByRole("button", { name: "Send text" }).click();
    ok(await b.getByTestId("text-in").textContent() === text, "text changed");
  }],
  ["says goodbye", async () => {
    await a.getByRole("button", { name: "Disconnect" }).click();
    await b.getByText(/disconnected\.$/).waitFor();
  }],
], ctx));
