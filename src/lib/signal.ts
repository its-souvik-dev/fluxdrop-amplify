/**
 * Packs a WebRTC handshake into roughly 100 bytes so it fits in an easy-to-scan QR code.
 * Only what differs between connections travels; the rest is rebuilt on the other side.
 *
 * Layout: [version << 4 | isAnswer] [reply tag: 2, answers only]
 *         [ufrag length, ufrag] [pwd length, pwd] [SHA-256 fingerprint: 32]
 *         then for each address: [kind] [4 or 16 bytes] [port: 2]
 */
export interface Signal {
  type: "offer" | "answer";
  ufrag: string;
  pwd: string;
  fingerprint: Uint8Array;
  addresses: { host: string; port: number }[];
  /** On an answer: start of the fingerprint it replies to, so an old code is spotted. */
  replyTo?: Uint8Array;
}

const VERSION = 1;
const MAX_ADDRESSES = 8;
export const MAX_MESSAGE = 65536;
const MDNS = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));

function ipv6ToBytes(ip: string): Uint8Array | null {
  const halves = ip.split("::");
  if (halves.length > 2 || /[^0-9a-f:]/i.test(ip)) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves[1] ? halves[1].split(":") : [];
  const gap = 8 - head.length - tail.length;
  if (halves.length === 1 ? gap !== 0 : gap < 1) return null;
  const groups = [...head, ...Array<string>(gap).fill("0"), ...tail].map((g) => parseInt(g, 16));
  if (groups.some((g) => !(g >= 0 && g <= 0xffff))) return null;
  return Uint8Array.from(groups.flatMap((g) => [g >> 8, g & 255]));
}

function hostToBytes(host: string): [number, Uint8Array] | null {
  if (MDNS.test(host)) return [2, unhex(host.slice(0, 36).replace(/-/g, ""))];
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const b = host.split(".").map(Number);
    return b.every((x) => x < 256) ? [0, Uint8Array.from(b)] : null;
  }
  const v6 = host.includes(":") ? ipv6ToBytes(host) : null;
  return v6 && [1, v6];
}

function bytesToHost(kind: number, b: Uint8Array): string {
  if (kind === 0) return b.join(".");
  const h = hex(b);
  if (kind === 2) return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`;
  return h.match(/.{4}/g)!.map((g) => parseInt(g, 16).toString(16)).join(":");
}

export function fromSdp(type: "offer" | "answer", sdp: string, replyTo?: Uint8Array): Signal {
  const get = (re: RegExp) => re.exec(sdp)?.[1]?.trim();
  const ufrag = get(/^a=ice-ufrag:(.+)$/m);
  const pwd = get(/^a=ice-pwd:(.+)$/m);
  const print = get(/^a=fingerprint:sha-256 (.+)$/im);
  if (!ufrag || !pwd || !print) throw new Error("This browser made a connection code FluxDrop can't use.");
  const addresses: Signal["addresses"] = [];
  // "srflx" is the public address, only present when a six-digit code is used. It goes first so it's never cut off.
  const found = [...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gim)].sort((a, b) => Number(b[3] === "srflx") - Number(a[3] === "srflx"));
  for (const m of found) {
    const host = m[1]!;
    if (hostToBytes(host) && !addresses.some((a) => a.host === host && a.port === Number(m[2]))) addresses.push({ host, port: Number(m[2]) });
  }
  return { type, ufrag, pwd, fingerprint: unhex(print.replace(/:/g, "")), addresses: addresses.slice(0, MAX_ADDRESSES), replyTo };
}

export function toSdp(s: Signal): string {
  const print = hex(s.fingerprint).toUpperCase().match(/../g)!.join(":");
  return [
    "v=0", "o=- 1 2 IN IP4 127.0.0.1", "s=-", "t=0 0", "a=group:BUNDLE 0",
    "m=application 9 UDP/DTLS/SCTP webrtc-datachannel", "c=IN IP4 0.0.0.0",
    ...s.addresses.map((a, i) => `a=candidate:${i + 1} 1 udp ${126 * 2 ** 24 + (65535 - i) * 256 + 255} ${a.host} ${a.port} typ host`),
    `a=ice-ufrag:${s.ufrag}`, `a=ice-pwd:${s.pwd}`, `a=fingerprint:sha-256 ${print}`,
    `a=setup:${s.type === "offer" ? "actpass" : "active"}`, "a=mid:0", "a=sctp-port:5000", `a=max-message-size:${MAX_MESSAGE}`, "",
  ].join("\r\n");
}

export function encodeSignal(s: Signal): string {
  const text = new TextEncoder();
  const u = text.encode(s.ufrag);
  const p = text.encode(s.pwd);
  const out: number[] = [(VERSION << 4) | (s.type === "answer" ? 1 : 0)];
  if (s.type === "answer") out.push(...(s.replyTo ?? new Uint8Array(2)).subarray(0, 2));
  out.push(u.length, ...u, p.length, ...p, ...s.fingerprint);
  for (const a of s.addresses) {
    const [kind, bytes] = hostToBytes(a.host)!;
    out.push(kind, ...bytes, a.port >> 8, a.port & 255);
  }
  return btoa(String.fromCharCode(...out)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const BAD = "That isn't a FluxDrop connection code.";

/** Accepts a full link or the bare code. Input comes from a camera or paste, so everything is checked. */
export function decodeSignal(input: string): Signal {
  const code = /#c=([\w-]+)/.exec(input)?.[1] ?? input.trim();
  if (!/^[\w-]{60,600}$/.test(code)) throw new Error(BAD);
  let b: Uint8Array;
  try { b = Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)); } catch { throw new Error(BAD); }
  let at = 0;
  const take = (n: number) => {
    if (at + n > b.length) throw new Error("That code is incomplete. Scan or copy it again.");
    return b.slice(at, (at += n));
  };
  const head = take(1)[0]!;
  if (head >> 4 !== VERSION) throw new Error(head >> 4 > VERSION && head >> 4 < 4 ? "The other device has a newer FluxDrop. Refresh this page and try again." : BAD);
  const type = head & 1 ? "answer" : "offer";
  const replyTo = type === "answer" ? take(2) : undefined;
  const text = (n: number, lo: number, hi: number) => {
    const s = String.fromCharCode(...take(n));
    // These go into the session description, so nothing that could start a new line gets through.
    if (n < lo || n > hi || !/^[A-Za-z0-9+/_-]+$/.test(s)) throw new Error(BAD);
    return s;
  };
  const ufrag = text(take(1)[0]!, 4, 64);
  const pwd = text(take(1)[0]!, 22, 128);
  const fingerprint = take(32);
  const addresses: Signal["addresses"] = [];
  while (at < b.length && addresses.length < MAX_ADDRESSES) {
    const kind = take(1)[0]!;
    if (kind > 2) throw new Error(BAD);
    const host = bytesToHost(kind, take(kind === 0 ? 4 : 16));
    const [hi, lo] = take(2) as unknown as [number, number];
    addresses.push({ host, port: hi * 256 + lo });
  }
  return { type, ufrag, pwd, fingerprint, addresses, replyTo };
}
