import { ok, pair, start, suite } from "./helpers.mjs";

const ctx = await start(4186);
const open = async (n) => { const p = await (await ctx.browser.newContext()).newPage(); ctx.watch(p, n); p.setDefaultTimeout(12000); return p; };
const a = await open("A"), b = await open("B");
const nav = (p, name) => p.getByRole("link", { name }).first().click();

process.exit(await suite("together", [
  ["pairs", async () => { await pair(a, b, ctx.base); }],
  ["types in one note from both sides at once", async () => {
    await nav(a, "Write together");
    await a.getByRole("button", { name: /^(New|Private) note$/ }).last().click();
    await a.getByTestId("note").pressSequentially("Hello world");
    await a.getByRole("button", { name: /Type together/ }).click();
    await b.getByText(/sharing a note with/).waitFor(); await nav(b, "Open");
    await b.waitForFunction(() => document.querySelector('[data-testid="note"]')?.innerText.trim() === "Hello world");
    const caret = async (p, at) => { await p.getByTestId("note").click(); await p.waitForTimeout(700); await p.keyboard.press(process.platform === "darwin" ? (at ? "Meta+ArrowRight" : "Meta+ArrowLeft") : at ? "End" : "Home"); };
    await caret(a, 0); await caret(b, 11);
    await Promise.all([a.keyboard.type("AAA 👋 ", { delay: 15 }), b.keyboard.type(" BBBBBB", { delay: 15 })]);
    await a.waitForTimeout(500);
    const [x, y] = await Promise.all([a, b].map((p) => p.getByTestId("note").locator("p").first().innerText()));
    ok(x === y && x === "AAA 👋 Hello world BBBBBB", `${x} | ${y}`);
    // Even in the same spot, each person's word stays whole.
    await caret(a, 0); await caret(b, 0);
    await Promise.all([a.keyboard.type("quick", { delay: 15 }), b.keyboard.type("brown", { delay: 15 })]);
    await a.waitForTimeout(500);
    const z = await b.getByTestId("note").locator("p").first().innerText();
    ok(z === await a.getByTestId("note").locator("p").first().innerText() && z.includes("quick") && z.includes("brown"), z);
  }],
  ["shares a screen, stops, and shares the other way", async () => {
    for (const [from, to] of [[a, b], [b, a]]) {
      await from.getByRole("link", { name: "Share" }).first().click(); await nav(from, "Share screen");
      await from.getByRole("button", { name: "Choose what to share" }).click();
      await from.getByTestId("my-screen").waitFor();
      // The second time round, that device is already on the page that shows it.
      if (from === a) { await to.getByText(/is sharing a screen/).waitFor(); await nav(to, "Watch"); }
      await to.waitForFunction(() => { const v = document.querySelector('[data-testid="their-screen"]'); return v?.videoWidth > 0 && v.currentTime > 0; });
      await from.getByRole("button", { name: "Stop sharing" }).click();
      await to.getByTestId("their-screen").waitFor({ state: "detached" });
    }
  }],
  ["still sends files afterwards, from any page", async () => {
    await a.getByRole("link", { name: "Share" }).first().click();
    await a.getByTestId("send-input").setInputFiles({ name: "n.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
    await b.getByText(/wants to send 1 file/).waitFor(); await nav(b, "Review");
    await b.getByRole("button", { name: "Accept", exact: true }).click();
    await b.locator('[data-way="in"][data-state="done"]').waitFor();
  }],
], ctx));
