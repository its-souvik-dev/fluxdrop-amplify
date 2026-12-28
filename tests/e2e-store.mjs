// Talks to the file storage directly, the way someone abusing it would.
import { introducer, ok, suite } from "./helpers.mjs";
const PORT = 8789, SITE = "http://localhost:4173", PIECE = 8 * 1024 * 1024 + 16;
const stop = await introducer(PORT, SITE, ["--var", "MAX_STORED:4000000000"]);
const go = (path, { method = "GET", body, ip = "203.0.113.1", origin = SITE, headers = {} } = {}) => fetch(`http://localhost:${PORT}${path}`, { method, body: body && !(body instanceof Uint8Array) ? JSON.stringify(body) : body, headers: { Origin: origin, "CF-Connecting-IP": ip, ...headers } });
const reserve = async (bytes, ip) => { const r = await go("/files", { method: "POST", body: { bytes }, ip }); return { status: r.status, ...(await r.json()) }; };
const put = (t, n, data) => go(`/data/${t.key}/${n}`, { method: "PUT", body: data, headers: { "X-Upload": t.upload } });
const finish = (t, parts, token = t.token) => go(`/files/${t.id}`, { method: "POST", body: { token, parts, lock: "{}", manifest: "m" } });

process.exit(await suite("store", [
  ["keeps two pieces and gives them back unchanged", async () => {
    const a = new Uint8Array(PIECE).fill(7), b = new Uint8Array(1000).fill(9), t = await reserve(PIECE + 1000);
    const parts = []; for (const [i, d] of [a, b].entries()) parts.push({ partNumber: i + 1, etag: (await (await put(t, i + 1, d)).json()).etag });
    ok((await go(`/files/${t.code}`)).status === 404, "worked before it was finished");
    ok((await finish(t, parts, "wrong")).status === 404, "a stranger finished it");
    ok((await finish(t, parts)).status === 200, "couldn't finish");
    const f = await (await go(`/files/${t.code}`)).json();
    ok(f.key === t.key && !("token" in f) && !("owner" in f), "said too much");
    for (const [i, d] of [a, b].entries()) ok(Buffer.compare(Buffer.from(await (await go(`/data/${t.key}/${i + 1}`)).arrayBuffer()), Buffer.from(d)) === 0, "changed");
    await go(`/files/${t.id}`, { method: "DELETE", headers: { "X-Token": "wrong" } });
    ok((await go(`/files/${t.code}`)).status === 200, "a stranger deleted it");
    await go(`/files/${t.id}`, { method: "DELETE", headers: { "X-Token": t.token } });
    ok((await go(`/files/${t.code}`)).status === 404 && (await go(`/data/${t.key}/1`)).status === 404, "still there after deleting");
  }],
  ["refuses more than was reserved", async () => {
    const t = await reserve(100);
    ok((await put(t, 1, new Uint8Array(5000))).status === 400, "took a bigger piece");
    ok((await put(t, 2, new Uint8Array(100))).status === 404, "took an extra piece");
    ok((await put({ ...t, key: t.key.replace(/^100-/, "9000000-") }, 1, new Uint8Array(9000000).subarray(0, PIECE))).status === 400, "took a forged size");
    ok((await finish(t, [])).status === 400, "finished with nothing");
  }],
  ["stops one person, then everyone, from filling it", async () => {
    ok((await reserve(2e9, "203.0.113.5")).status === 413, "took 2 GB");
    const r = []; for (let i = 0; i < 4; i++) r.push((await reserve(1e9, "203.0.113.6")).status);
    ok(r.join() === "200,200,200,429", `one person: ${r}`);
    const s = [(await reserve(9e8, "203.0.113.7")).status, (await reserve(9e8, "203.0.113.8")).status];
    ok(s.join() === "200,507", `everyone: ${s}`);
  }],
  ["turns away other sites and guessing", async () => {
    ok((await go("/files/123456", { origin: "https://evil.example" })).status === 403, "another site got in");
    const n = await Promise.all(Array.from({ length: 30 }, (_, i) => go(`/files/${100000 + i}`, { ip: "198.51.100.9" }).then((r) => r.status)));
    ok(n.filter((x) => x === 404).length <= 20 && n.includes(429), `not limited: ${n}`);
  }],
], { problems: [], stop: async () => stop() }));
