export interface Finding { level: "danger" | "warn" | "ok"; title: string; detail: string }
export interface LinkReport { url: URL; host: string; shownHost: string; site: string; clean: string; removed: string[]; inner: string | null; findings: Finding[] }

const TRACK = /^(utm_.+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|igshid|igsh|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|vero_id|oly_enc_id|oly_anon_id|ref_src|ref_url|srsltid|si|spm|scid)$/i;
const SHORT = new Set("bit.ly tinyurl.com t.co goo.gl ow.ly is.gd buff.ly cutt.ly rebrand.ly shorturl.at rb.gy lnkd.in t.ly bl.ink tiny.cc v.gd s.id amzn.to youtu.be fb.me wa.me trib.al dub.sh short.io".split(" "));
const BRANDS: Record<string, string[]> = {
  paypal: ["paypal.com", "paypal.me"], google: ["google.com", "goo.gl", "googleapis.com", "withgoogle.com"], apple: ["apple.com"], icloud: ["icloud.com"], microsoft: ["microsoft.com", "microsoftonline.com"], outlook: ["outlook.com"], office365: ["office.com"],
  amazon: ["amazon.com", "amazon.in", "amazon.co.uk", "amazon.de", "amazon.fr", "amazon.ca", "amazon.co.jp", "amazonaws.com"], facebook: ["facebook.com"], instagram: ["instagram.com"], whatsapp: ["whatsapp.com"], netflix: ["netflix.com"], linkedin: ["linkedin.com"], telegram: ["telegram.org"], dropbox: ["dropbox.com"], github: ["github.com", "github.io", "githubusercontent.com"], binance: ["binance.com"], coinbase: ["coinbase.com"], steamcommunity: ["steamcommunity.com"], dhl: ["dhl.com", "dhl.de"], fedex: ["fedex.com"],
};
const TWO_PART = /^(co|com|net|org|gov|ac|edu)\.[a-z]{2}$/;

/** The part of an address someone has to register, which is what tells you who runs it. */
export function siteOf(host: string): string {
  const l = host.split(".");
  return l.slice(TWO_PART.test(l.slice(-2).join(".")) ? -3 : -2).join(".");
}

/** RFC 3492 decoding, to show what a disguised address looks like on screen. */
export function fromPunycode(label: string): string {
  if (!label.startsWith("xn--")) return label;
  const s = label.slice(4);
  const cut = s.lastIndexOf("-");
  const out = cut > 0 ? Array.from(s.slice(0, cut)) : [];
  let n = 128, i = 0, bias = 72;
  for (let p = cut > 0 ? cut + 1 : 0; p < s.length;) {
    const old = i;
    for (let w = 1, k = 36; ; k += 36) {
      const c = s.charCodeAt(p++);
      const d = c >= 48 && c < 58 ? c - 22 : c >= 97 && c < 123 ? c - 97 : 36;
      if (d >= 36) return label;
      i += d * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (d < t) break;
      w *= 36 - t;
    }
    const len = out.length + 1;
    let delta = old === 0 ? Math.floor(i / 700) : (i - old) >> 1;
    delta += Math.floor(delta / len);
    let k = 0;
    for (; delta > 455; k += 36) delta = Math.floor(delta / 35);
    bias = k + Math.floor((36 * delta) / (delta + 38));
    n += Math.floor(i / len);
    i %= len;
    if (n > 0x10ffff) return label;
    out.splice(i++, 0, String.fromCodePoint(n));
  }
  return out.join("");
}

function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length < b.length ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
}
// Letters from other alphabets, and digits, that pass for Latin ones at a glance.
const LOOK: Record<string, string> = { "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ӏ": "l", "ԁ": "d", "ɡ": "g", "ո": "n", "ѕ": "s", "ј": "j", "һ": "h", "ο": "o", "α": "a", "ν": "v", "ı": "i" };
const plain = (s: string) => Array.from(s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""), (c) => LOOK[c] ?? c).join("").replace(/rn/g, "m").replace(/vv/g, "w");

export function inspectLink(input: string): LinkReport {
  let raw = input.trim().replace(/^<|>$/g, "");
  // People often defang suspicious links before sharing them.
  raw = raw.replace(/^hxxp/i, "http").replace(/\[\.\]|\(\.\)/g, ".");
  if (/^(javascript|data|vbscript|file|blob):/i.test(raw)) throw new Error(`This starts with “${raw.split(":")[0]!.toLowerCase()}:”, so it runs code or opens a file instead of visiting a site. Don't open it.`);
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("That doesn't look like a web address."); }
  if (!/^https?:$/.test(url.protocol)) throw new Error(`This opens an app through “${url.protocol}”, not a website.`);
  const host = url.hostname.replace(/\.$/, "");
  const isIp = /^\d+(\.\d+){3}$/.test(host) || host.startsWith("[");
  if (!isIp && !host.includes(".") && host !== "localhost") throw new Error("That doesn't look like a web address.");
  const labels = host.split(".").map(fromPunycode);
  const shownHost = labels.join(".");
  const site = isIp ? host : siteOf(host);
  const f: Finding[] = [];
  const add = (level: Finding["level"], title: string, detail: string) => f.push({ level, title, detail });

  if (url.username || url.password) add("danger", "The start of this link is a decoy", `Everything before the @ is ignored. It really goes to ${shownHost}.`);
  if (host.includes("xn--")) {
    const twin = Object.keys(BRANDS).find((b) => labels.some((l) => plain(l).includes(b)));
    if (twin) add("danger", `Imitates “${twin}” with lookalike letters`, `Some letters come from another alphabet. The real address is ${host}.`);
    else add("warn", "Uses letters from another alphabet", `That's normal for many languages, but can also disguise an address. Its plain form is ${host}.`);
  }
  if (isIp) {
    const local = /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || /^\[(::1|f[cde])/i.test(host);
    if (local) add("warn", "Points to a device on your own network", "Such as a router or printer. Links from other people shouldn't lead there.");
    else add("danger", "Uses a number instead of a name", "Real companies almost never send links like this.");
  } else if (!host.includes("xn--")) {
    const main = site.split(".")[0]!;
    for (const [brand, real] of Object.entries(BRANDS)) {
      if (real.includes(site) || SHORT.has(site) || site.startsWith(`${brand}.`)) continue;
      const words = host.split(/[.-]/);
      if (words.includes(brand)) { add("danger", `Mentions “${brand}” but isn't theirs`, `It belongs to ${site}. The real one is ${real[0]}.`); break; }
      if (brand.length > 4 && main !== brand && (plain(main) === brand || near(main, brand) || main.split("-").some((w) => w !== brand && plain(w) === brand))) { add("danger", `Looks like “${brand}”, but isn't`, `Check the spelling: ${site}. The real one is ${real[0]}.`); break; }
    }
  }
  if (SHORT.has(site)) add("warn", "Shortened link", "It hides where it leads. FluxDrop can't follow it for you, because asking the shortener would need a server.");
  if (url.protocol === "http:") add("warn", "Not encrypted", "Others on the same network could read or change what you see. Don't enter passwords there.");
  if (url.port) add("warn", `Uses unusual port ${url.port}`, "Public websites rarely need this.");
  const file = /\.(exe|msi|scr|bat|cmd|ps1|vbs|js|jar|apk|dmg|pkg|iso|lnk|hta)$/i.exec(url.pathname);
  if (file) add("warn", `Downloads a ${file[0].toLowerCase()} file`, "This kind of file can run programs on your device.");
  if (/\.(zip|mov)$/i.test(host)) add("warn", "The address ends like a file name", "It's a website, not a file.");
  if (!isIp && host.split(".").length > 5) add("warn", "Unusually long address", `Only the end matters: ${site}.`);

  const clean = new URL(url);
  const removed: string[] = [];
  let inner: string | null = null;
  for (const [k, v] of [...url.searchParams]) {
    if (TRACK.test(k)) { if (!removed.includes(k)) removed.push(k); clean.searchParams.delete(k); }
    if (!inner && /^https?:\/\/[^/]+/i.test(v)) { try { const u = new URL(v); if (siteOf(u.hostname) !== site) inner = u.href; } catch { /* Not a link. */ } }
  }
  if (inner) add("warn", "May pass you on to another site", `It contains a link to ${new URL(inner).hostname}.`);
  clean.username = ""; clean.password = "";
  if (!f.length) add("ok", "Nothing suspicious in the address", "That isn't proof the site is safe, only that the link itself has no common warning signs.");
  return { url, host, shownHost, site, clean: clean.href, removed, inner, findings: f.sort((a, b) => Number(b.level === "danger") - Number(a.level === "danger")) };
}
