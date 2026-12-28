import { asText, decodeBytes, encodeBytes } from "./base64";

export interface Token { header: Record<string, unknown>; payload: Record<string, unknown>; headerText: string; payloadText: string; signature: string; signed: string }

export function readToken(input: string): Token {
  const raw = input.trim().replace(/^(authorization:\s*)?bearer\s+/i, "").replace(/\s+/g, "");
  const parts = raw.split(".");
  if (parts.length === 5) throw new Error("This token is encrypted (JWE), so its contents can't be read without the key.");
  if (parts.length !== 3) throw new Error(`A JWT has three parts separated by dots. This has ${parts.length}.`);
  const part = (s: string, name: string) => {
    let text: string | null = null;
    try { text = asText(decodeBytes(s)); } catch { /* Reported below. */ }
    let value: unknown;
    try { value = JSON.parse(text ?? ""); } catch { throw new Error(`The ${name} isn't readable. Check that the whole token was copied.`); }
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`The ${name} isn't a JSON object.`);
    return { text: text!, value: value as Record<string, unknown> };
  };
  const h = part(parts[0]!, "header");
  const p = part(parts[1]!, "payload");
  return { header: h.value, payload: p.value, headerText: h.text, payloadText: p.text, signature: parts[2]!, signed: `${parts[0]}.${parts[1]}` };
}

const HASH: Record<string, string> = { "256": "SHA-256", "384": "SHA-384", "512": "SHA-512" };

export function keyKind(alg: unknown): "secret" | "public" | null {
  return typeof alg !== "string" ? null : /^HS(256|384|512)$/.test(alg) ? "secret" : /^(RS|PS|ES)(256|384|512)$/.test(alg) ? "public" : null;
}

/** The key is a shared secret for HS tokens, or a public key (PEM or JWK) for RS, PS and ES. */
export async function verifyToken(t: Token, key: string, secretIsBase64: boolean): Promise<boolean> {
  const alg = String(t.header.alg);
  const hash = HASH[alg.slice(2)];
  const kind = keyKind(alg);
  if (!kind || !hash) throw new Error(`Checking “${alg}” signatures isn't supported.`);
  const data = new TextEncoder().encode(t.signed);
  const sig = decodeBytes(t.signature);
  if (kind === "secret") {
    const bytes = secretIsBase64 ? decodeBytes(key) : new TextEncoder().encode(key);
    const k = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash }, false, ["verify"]);
    return crypto.subtle.verify("HMAC", k, sig, data);
  }
  const family = alg.slice(0, 2);
  const curve = { "256": "P-256", "384": "P-384", "512": "P-521" }[alg.slice(2)]!;
  const algo = family === "ES" ? { name: "ECDSA", namedCurve: curve } : { name: family === "PS" ? "RSA-PSS" : "RSASSA-PKCS1-v1_5", hash };
  let k: CryptoKey;
  try {
    k = key.trim().startsWith("{")
      ? await crypto.subtle.importKey("jwk", JSON.parse(key), algo, false, ["verify"])
      : await crypto.subtle.importKey("spki", decodeBytes(key.replace(/-----[^-]+-----/g, "")), algo, false, ["verify"]);
  } catch { throw new Error("That key can't be used. Paste a public key that starts with BEGIN PUBLIC KEY, or a JWK."); }
  const how = family === "ES" ? { name: "ECDSA", hash } : family === "PS" ? { name: "RSA-PSS", saltLength: Number(alg.slice(2)) / 8 } : "RSASSA-PKCS1-v1_5";
  return crypto.subtle.verify(how, k, sig, data);
}

export async function makeSample(): Promise<{ token: string; secret: string }> {
  const secret = "your-256-bit-secret";
  const e = (o: object) => encodeBytes(new TextEncoder().encode(JSON.stringify(o)), true);
  const now = Math.floor(Date.now() / 1000);
  const body = `${e({ alg: "HS256", typ: "JWT" })}.${e({ sub: "1234567890", name: "Asha Roy", admin: true, iat: now, exp: now + 3600 })}`;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return { secret, token: `${body}.${encodeBytes(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body))), true)}` };
}
