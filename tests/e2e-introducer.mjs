// Talks to the introducer directly, the way someone abusing it would.
import { introducer, ok, suite } from "./helpers.mjs";

const PORT = 8788, SITE = "http://localhost:4173";
const stop = await introducer(PORT, SITE);
let visitor = 0;
/** Each call comes from a different made-up address unless one is given. */
function connect(path, { origin = SITE, ip = `203.0.113.${++visitor}` } = {}) {
  const ws = new WebSocket(`ws://localhost:${PORT}${path}`, { headers: { Origin: origin, "CF-Connecting-IP": ip } });
  const got = [], waits = [];
  const c = { ws, got, closed: new Promise((r) => ws.addEventListener("close", (e) => r(e.code))), next: () => (got.length ? Promise.resolve(got.shift()) : new Promise((r, j) => { waits.push(r); setTimeout(() => j(new Error("no message")), 4000); })) };
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); const w = waits.shift(); if (w) w(m); else got.push(m); });
  ws.addEventListener("error", () => {});
  return c;
}
const host = async () => { const h = connect("/host"); return { ...h, code: (await h.next()).code }; };

process.exit(await suite("introducer", [
  ["passes one message each way, then closes", async () => {
    const h = await host();
    ok(/^\d{6}$/.test(h.code), `odd code ${h.code}`);
    const g = connect(`/join/${h.code}`);
    ok((await g.next()).t === "joined" && (await h.next()).t === "joined", "not joined");
    h.ws.send("offer-from-host"); ok((await g.next()).data === "offer-from-host", "offer lost");
    g.ws.send("answer-from-guest"); ok((await h.next()).data === "answer-from-guest", "answer lost");
    ok(await h.closed === 4200 && await g.closed === 4200, "stayed open");
    ok(await connect(`/join/${h.code}`).closed === 4404, "a used code still worked");
  }],
  ["lets only the first of two people in", async () => {
    const h = await host();
    const both = [connect(`/join/${h.code}`), connect(`/join/${h.code}`)];
    const r = await Promise.all(both.map((g) => Promise.race([g.next().then((m) => m.t), g.closed])));
    ok(r.filter((x) => x === "joined").length === 1 && r.includes(4404), `got ${r}`);
    both.forEach((g) => g.ws.close());
  }],
  ["turns away unused codes, other sites and odd messages", async () => {
    ok(await connect("/join/000000").closed === 4404, "found a room that isn't there");
    ok(await connect("/host", { origin: "https://evil.example" }).closed === 1006, "another site got in");
    for (const bad of ["x".repeat(2000), "<script>"]) { const h = await host(); connect(`/join/${h.code}`); await h.next(); h.ws.send(bad); ok(await h.closed === 4400, "accepted"); }
    const early = await host(); early.ws.send("hello"); ok(await early.closed === 4400, "sent before anyone joined");
  }],
  ["tells the host when the other device leaves", async () => {
    const h = await host(); const g = connect(`/join/${h.code}`); await g.next(); await h.next();
    const t = Date.now(); g.ws.close();
    ok((await h.next()).code === 4410 && Date.now() - t < 1000, "host left waiting");
  }],
  ["slows down guessing from one address", async () => {
    const codes = await Promise.all(Array.from({ length: 30 }, (_, i) => connect(`/join/${String(i).padStart(6, "0")}`, { ip: "198.51.100.7" }).closed));
    const v6 = await Promise.all(Array.from({ length: 30 }, (_, i) => connect("/join/000001", { ip: `2001:db8:1:2::${i + 1}` }).closed));
    console.log(`        let through: ${codes.filter((c) => c === 4404).length} and ${v6.filter((c) => c === 4404).length} of 30`);
    for (const list of [codes, v6]) ok(list.filter((c) => c === 4404).length <= 20 && list.includes(4429), `not limited: ${list}`);
  }],
], { problems: [], stop: async () => stop() }));
