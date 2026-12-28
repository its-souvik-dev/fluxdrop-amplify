import { introducer, ok, start, suite } from "./helpers.mjs";

const [ctx, stop] = await Promise.all([start(4189), introducer(8787, "http://localhost:4189")]);
const open = async (n) => {
  const p = await (await ctx.browser.newContext()).newPage();
  p.setDefaultTimeout(15000);
  ctx.watch(p, n);
  // Lets a test speak on the link by hand, as a tampered FluxDrop could.
  await p.addInitScript(() => {
    const make = RTCPeerConnection.prototype.createDataChannel;
    RTCPeerConnection.prototype.createDataChannel = function (...a) { window.pc = this; return (window.dc = make.apply(this, a)); };
  });
  return p;
};
const a = await open("A"), b = await open("B");
const codeOf = async (p) => { await p.locator("[data-testid=my-code]").waitFor(); return p.getByTestId("my-code").getAttribute("data-code"); };
const show = async (p) => { await p.goto("about:blank"); await p.goto(`${ctx.base}/drop/#nearby`); await p.getByRole("button", { name: "Use a six-digit code" }).click(); };
const type = async (p, code) => { await p.getByLabel("Code on the other device").fill(code); await p.getByRole("button", { name: "Connect", exact: true }).click(); };
const meet = async () => { await Promise.all([show(a), show(b)]); await type(b, await codeOf(a)); return Promise.all([a, b].map((p) => p.getByTestId("check-words").innerText())); };

const failed = await suite("codes", [
  ["contacts nothing until a code is chosen", async () => {
    const sockets = [];
    a.on("websocket", (w) => sockets.push(w.url()));
    await a.goto(`${ctx.base}/drop/#nearby`);
    await a.waitForFunction(() => document.querySelector('[data-testid="copy-link"]')?.dataset.link);
    ok(!sockets.length && await a.evaluate(() => window.pc.getConfiguration().iceServers.length) === 0, "something was contacted");
  }],
  ["explains wrong codes and keeps this device's own code", async () => {
    await show(b);
    const own = await codeOf(b);
    await type(b, own); await b.getByText("this device's own code").waitFor();
    await type(b, own === "000000" ? "000001" : "000000"); await b.getByText("No device is showing that code").waitFor();
    ok(await codeOf(b) === own, "own code was lost");
  }],
  ["connects by code, with nothing shared until both confirm", async () => {
    const [x, y] = await meet();
    ok(x === y && x.split("\n").length === 3, `words differ: ${x} / ${y}`);
    console.log(`        public address found: ${await a.evaluate(() => /typ srflx/.test(window.pc.localDescription.sdp))}`);
    await b.evaluate(() => { for (const m of [{ t: "ready" }, { t: "text", text: "too early" }, { t: "offer", batch: "b", files: [{ id: "f", name: "x", size: 1, type: "" }] }]) window.dc.send(`.${JSON.stringify(m)}`); });
    await a.waitForTimeout(300);
    ok(!(await a.getByTestId("connected").count()), "connected without a person agreeing");
    await a.getByRole("button", { name: "They match" }).click();
    await b.getByRole("button", { name: "They match" }).click();
    await Promise.all([a, b].map((p) => p.getByTestId("connected").waitFor()));
    ok(!(await a.getByText("too early").count()) && !(await a.getByText("wants to send").count()), "early messages got through");
  }],
  ["sends files and text on that link", async () => {
    await b.getByTestId("send-input").setInputFiles({ name: "hello.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
    await a.getByRole("button", { name: "Accept", exact: true }).click();
    await a.locator('[data-way="in"][data-state="done"]').waitFor();
  }],
  ["counts the introducer on the privacy page", async () => {
    await a.getByRole("link", { name: "Privacy" }).first().click();
    await a.getByText("For your six-digit code").waitFor();
    ok(await a.getByTestId("others").textContent() === "2", "wrong count");
  }],
  ["stops when the words don't match", async () => {
    await meet();
    await a.getByRole("button", { name: "They don’t" }).click();
    await a.getByText("nothing was shared").waitFor();
    await b.getByText(/disconnected\.$/).waitFor();
    await a.getByRole("button", { name: "Get a new code" }).click();
    await codeOf(a);
  }],
  ["refuses a device that changes its number after seeing the other's", async () => {
    await Promise.all([show(a), show(b)]);
    await a.evaluate(() => { const send = RTCDataChannel.prototype.send; RTCDataChannel.prototype.send = function (d) { return send.call(this, typeof d === "string" && d.includes('"nonce"') ? `.${JSON.stringify({ t: "nonce", value: "ab".repeat(32) })}` : d); }; });
    await type(b, await codeOf(a));
    await b.getByText("Disconnected", { exact: true }).waitFor();
    ok(!(await b.getByTestId("check-words").count()), "showed words anyway");
  }],
  ["goes back to QR codes", async () => {
    await show(b);
    await b.getByRole("button", { name: "Use QR codes instead" }).click();
    await b.waitForFunction(() => document.querySelector('[data-testid="copy-link"]')?.dataset.link);
  }],
], ctx);
stop();
process.exit(failed);
