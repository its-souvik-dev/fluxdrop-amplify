import { describe, expect, it } from "vitest";
import { asText, decodeBytes, encodeBytes } from "@/lib/base64";
import { compare } from "@/lib/compare";
import { formatJson } from "@/lib/format-json";
import { buildTree, layout } from "@/lib/json-tree";
import { makeSample, readToken, verifyToken } from "@/lib/jwt";
import { fromPunycode, inspectLink, siteOf } from "@/lib/link";
import { makePassphrase, makePassword, randomInt } from "@/lib/random";
import { decodeSignal, encodeSignal, fromSdp, toSdp, type Signal } from "@/lib/signal";
import { FrameReader, parseControl, toFrames } from "@/features/transfer/protocol";
import { safePath, uniqueNames } from "@/utils/format";
import { formatRanges, parseRanges } from "@/utils/ranges";

const signal: Signal = {
  type: "answer", ufrag: "aB+/", pwd: "abcdefghijklmnopqrstuvwx", fingerprint: Uint8Array.from({ length: 32 }, (_, i) => i * 7 & 255), replyTo: Uint8Array.of(9, 200),
  addresses: [{ host: "3f2504e0-4f89-41d3-9a0c-0305e82c3301.local", port: 51234 }, { host: "192.168.1.20", port: 80 }, { host: "fe80::1:2", port: 65535 }],
};

describe("connection codes", () => {
  it("survive a round trip", () => {
    const back = decodeSignal(encodeSignal(signal));
    expect(back).toMatchObject({ type: "answer", ufrag: signal.ufrag, pwd: signal.pwd, fingerprint: signal.fingerprint, replyTo: signal.replyTo });
    expect(back.addresses.map((a) => a.host)).toEqual(["3f2504e0-4f89-41d3-9a0c-0305e82c3301.local", "192.168.1.20", "fe80:0:0:0:0:0:1:2"]);
    expect(fromSdp("answer", toSdp(back), back.replyTo)).toEqual(back);
  });
  it("keep the public address, whatever else there is", () => {
    const line = (i: number, ip: string, type: string) => `a=candidate:${i} 1 udp 1 ${ip} ${5000 + i} typ ${type}`;
    const sdp = [`a=ice-ufrag:abcd`, `a=ice-pwd:${signal.pwd}`, `a=fingerprint:sha-256 ${Array(32).fill("AB").join(":")}`, ...Array.from({ length: 10 }, (_, i) => line(i, `10.0.0.${i}`, "host")), line(20, "203.0.113.9", "srflx raddr 0.0.0.0 rport 0")].join("\r\n");
    const s = fromSdp("offer", sdp);
    expect(s.addresses).toHaveLength(8);
    expect(s.addresses[0]).toEqual({ host: "203.0.113.9", port: 5020 });
  });
  it("read from a full link", () => expect(decodeSignal(`https://x.test/drop/#c=${encodeSignal(signal)}`).ufrag).toBe(signal.ufrag));
  it("reject rubbish, cut codes and line breaks", () => {
    const code = encodeSignal(signal);
    for (const bad of ["", "hello", "https://example.com", "A".repeat(200), code.slice(0, 70), `${code}!`]) expect(() => decodeSignal(bad)).toThrow();
    expect(() => decodeSignal(encodeSignal({ ...signal, ufrag: "ab\r\na=x" }))).toThrow();
  });
});

describe("messages from the other device", () => {
  it("make file names safe", () => {
    const m = parseControl(JSON.stringify({ t: "offer", batch: "b", files: [{ id: "1", name: "../../etc/passwd", size: 1, type: "text/html\nx" }] }));
    expect(m).toMatchObject({ files: [{ name: "etc/passwd", type: "" }] });
  });
  it("drop anything malformed", () => {
    for (const bad of ["", "[]", "null", "{}", '{"t":"offer","batch":"b","files":[{"id":"1","name":"a","size":-1,"type":""}]}', '{"t":"file","id":"../x"}', '{"t":"ack","id":"a","bytes":1.5}', '{"t":"rtc","type":"rollback","sdp":""}', '{"t":"nonce","value":"abc"}', '{"t":"commit"}']) expect(parseControl(bad)).toBeNull();
  });
  it("join long messages", () => {
    const text = "é👋".repeat(20_000);
    const r = new FrameReader();
    const out = toFrames({ t: "text", text }).map((f) => r.push(f));
    expect(out.at(-1)).toEqual({ t: "text", text });
    expect(out.slice(0, -1).every((x) => x === null)).toBe(true);
  });
});

describe("JSON", () => {
  it("keeps long numbers, repeated keys and escapes", () => {
    const r = formatJson('{"a":90071992547409931,"a":1.0,"b":"\\u00e9","c":[],"d":{}}', "  ");
    expect(r.ok && r.text).toBe('{\n  "a": 90071992547409931,\n  "a": 1.0,\n  "b": "\\u00e9",\n  "c": [],\n  "d": {}\n}');
  });
  it("agrees with JSON.parse on what is valid", () => {
    const cases = ["1", "-0", "01", "+1", ".5", "1.", "1e5", "1e", "[1,]", "[,1]", "[1 2]", '{"a"}', '{"a":}', '{"a":1,}', "{a:1}", "'a'", '"a\nb"', '"\\x"', "[", "]", "{]", "nul", "true false", " [ 1 , 2 ] ", '""', "", "NaN", "[[[]]]", '{"a":{"b":[1,{"c":null}]}}', "1.2.3", "truex", "/*x*/1"];
    for (const c of cases) { let valid = true; try { JSON.parse(c); } catch { valid = false; } expect([c, formatJson(c, " ").ok]).toEqual([c, valid]); }
  });
  it("points at the error", () => expect(formatJson('{\n  "a": 1\n  "b": 2\n}', "  ")).toMatchObject({ ok: false, line: 3, column: 3 }));
  it("draws nodes without overlaps", () => {
    const t = buildTree(JSON.stringify({ a: 1, b: { c: [1, 2, { d: 1 }], e: {} }, f: [{ x: 1 }, { y: { z: 1 } }] }));
    const { items } = layout(t, new Set());
    for (const p of items) for (const q of items) if (p !== q && p.x === q.x) expect(p.y + p.h <= q.y || q.y + q.h <= p.y).toBe(true);
    expect(layout(t, new Set(["0"])).items).toHaveLength(1);
  });
});

describe("links", () => {
  const level = (u: string) => inspectLink(u).findings.map((f) => f.level);
  it("flags fakes", () => {
    for (const u of ["http://paypal.com.evil-site.ru/x", "https://paypa1.com", "https://google.com@evil.test/", "http://8.8.8.8/a", "https://xn--pypal-4ve.com", "https://secure-paypal.com", "https://rnicrosoft.com", "http://3232235777x.com@1.2.3.4", "https://arnazon.com"]) expect([u, level(u).includes("danger")]).toEqual([u, true]);
  });
  it("leaves real sites alone", () => {
    for (const u of ["https://www.paypal.com/in", "https://accounts.google.com", "https://google.co.in", "https://example.org/a", "https://apple.com", "https://bbc.co.uk", "https://docs.github.com", "https://simple.com"]) expect([u, level(u)]).toEqual([u, ["ok"]]);
  });
  it("removes tracking only", () => {
    const r = inspectLink("https://shop.test/a?id=5&utm_source=x&fbclid=y&q=a%20b#top");
    expect(r.removed).toEqual(["utm_source", "fbclid"]);
    expect(r.clean).toContain("id=5"); expect(r.clean).toContain("#top"); expect(r.clean).not.toContain("utm");
  });
  it("refuses links that run code", () => { for (const u of ["javascript:alert(1)", "data:text/html,x", "not a link"]) expect(() => inspectLink(u)).toThrow(); });
  it("reads names", () => { expect(fromPunycode("xn--mnchen-3ya")).toBe("münchen"); expect(fromPunycode("xn--p1ai")).toBe("рф"); expect(siteOf("a.b.co.uk")).toBe("b.co.uk"); });
});

describe("Base64 and tokens", () => {
  it("handles any text and bytes", () => {
    const s = "Hello, সবাই 👋";
    expect(asText(decodeBytes(encodeBytes(new TextEncoder().encode(s), true)))).toBe(s);
    expect(asText(Uint8Array.of(0xff, 0xfe, 0))).toBeNull();
    expect(() => decodeBytes("a$b=")).toThrow(/\$/); expect(() => decodeBytes("abcde")).toThrow(/cut short/);
  });
  it("verifies HMAC and public keys", async () => {
    const { token, secret } = await makeSample();
    expect(await verifyToken(readToken(token), secret, false)).toBe(true);
    expect(await verifyToken(readToken(token), "wrong", false)).toBe(false);
    for (const [alg, gen, sign] of [["RS256", { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1) }, "RSASSA-PKCS1-v1_5"], ["ES256", { name: "ECDSA", namedCurve: "P-256" }, { name: "ECDSA", hash: "SHA-256" }]] as const) {
      const k = await crypto.subtle.generateKey(gen as EcKeyGenParams, true, ["sign", "verify"]) as CryptoKeyPair;
      const enc = (o: unknown) => encodeBytes(new TextEncoder().encode(JSON.stringify(o)), true);
      const body = `${enc({ alg })}.${enc({ a: 1 })}`;
      const t = `${body}.${encodeBytes(new Uint8Array(await crypto.subtle.sign(sign, k.privateKey, new TextEncoder().encode(body))), true)}`;
      const pem = `-----BEGIN PUBLIC KEY-----\n${encodeBytes(new Uint8Array(await crypto.subtle.exportKey("spki", k.publicKey)))}\n-----END PUBLIC KEY-----`;
      expect(await verifyToken(readToken(t), pem, false)).toBe(true);
      expect(await verifyToken(readToken(t.replace(enc({ a: 1 }), enc({ a: 2 }))), pem, false)).toBe(false);
    }
  });
});

describe("random", () => {
  it("is even and in range", () => {
    const n = Array.from({ length: 6 }, () => 0);
    for (let i = 0; i < 60_000; i++) n[randomInt(6)]!++;
    for (const c of n) expect(Math.abs(c - 10_000)).toBeLessThan(600);
  });
  it("includes every chosen kind", () => { for (let i = 0; i < 200; i++) { const { value } = makePassword(6, ["lower", "upper", "digits", "symbols"], true); expect(value).toHaveLength(6); expect(value).toMatch(/[a-z]/); expect(value).toMatch(/[A-Z]/); expect(value).toMatch(/\d/); expect(value).not.toMatch(/[Il1O0o]/); } });
  it("counts strength", () => expect(Math.floor(makePassphrase(6, " ", false, false).bits)).toBe(77));
});

describe("small helpers", () => {
  it("compares lines", () => {
    expect(compare("a\nb\nc", "a\nB\nc", false)!.map((l) => l.kind)).toEqual(["same", "del", "add", "same"]);
    expect(compare("a\nB", "A\nb", false, true)!.every((l) => l.kind === "same")).toBe(true);
    expect(compare("a\r\nb", "a\nb", false)!.every((l) => l.kind === "same")).toBe(true);
  });
  it("cleans paths", () => { expect(safePath("..\\..\\a/./b")).toBe("a/b"); expect(uniqueNames(["a.txt", "a.txt"])).toEqual(["a.txt", "a (2).txt"]); });
  it("reads page ranges", () => { const r = parseRanges("1-3, 5", 6); expect(r).toBeTruthy(); expect(formatRanges).toBeTypeOf("function"); });
});
