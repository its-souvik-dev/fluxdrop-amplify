"use client";
import { Check, Copy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice, Switch, TextArea } from "@/components/ui/controls";
import { copyText } from "@/lib/download";
import { formatJson } from "@/lib/format-json";
import { keyKind, makeSample, readToken, verifyToken, type Token } from "@/lib/jwt";

const NAMES: Record<string, string> = { iss: "Issued by", sub: "About", aud: "Meant for", exp: "Expires", nbf: "Valid from", iat: "Issued", jti: "Token ID" };
const pretty = (s: string) => { const r = formatJson(s, "  "); return r.ok ? r.text : s; };

function ago(seconds: number): string {
  const f = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const a = Math.abs(seconds);
  return a < 90 ? f.format(Math.round(seconds), "second") : a < 5400 ? f.format(Math.round(seconds / 60), "minute") : a < 129600 ? f.format(Math.round(seconds / 3600), "hour") : a < 63e6 ? f.format(Math.round(seconds / 86400), "day") : f.format(Math.round(seconds / 31557600), "year");
}

export function JwtTool() {
  const [text, setText] = useState("");
  const [key, setKey] = useState("");
  const [b64, setB64] = useState(false);
  const [check, setCheck] = useState<{ ok: boolean; message: string } | null>(null);
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() / 1000), 1000); return () => clearInterval(t); }, []);
  const { token, error } = useMemo((): { token?: Token; error?: string } => {
    if (!text.trim()) return {};
    try { return { token: readToken(text) }; } catch (e) { return { error: (e as Error).message }; }
  }, [text]);
  const kind = token && keyKind(token.header.alg);

  useEffect(() => {
    setCheck(null);
    if (!token || !key) return;
    let live = true;
    verifyToken(token, key, b64).then((ok) => live && setCheck({ ok, message: ok ? "The signature matches this key." : "The signature doesn’t match. The token was changed, or this is the wrong key." }), (e: Error) => live && setCheck({ ok: false, message: e.message }));
    return () => { live = false; };
  }, [token, key, b64]);

  const time = (k: string) => (typeof token?.payload[k] === "number" ? (token.payload[k] as number) : null);
  const exp = time("exp");
  const nbf = time("nbf");
  const state = exp !== null && exp <= now ? `Expired ${ago(exp - now)}` : nbf !== null && nbf > now ? `Not valid yet. Starts ${ago(nbf - now)}` : exp !== null ? `Expires ${ago(exp - now)}` : "Never expires";

  return (
    <div>
      <TextArea label="Token" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a JWT. It stays on this page." spellCheck={false} autoCapitalize="off" className="min-h-36 font-mono text-[14px] break-all max-sm:text-base" />
      {!text && <Button className="mt-3" variant="quiet" onClick={async () => { const s = await makeSample(); setText(s.token); setKey(s.secret); setB64(false); }}>Try a sample</Button>}
      {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
      {token && (
        <>
          <p className="mt-8 text-[28px] leading-tight font-semibold sm:text-[40px]" data-testid="jwt-state">{state}</p>
          {String(token.header.alg).toLowerCase() === "none" && <div className="mt-4"><Notice tone="error">This token has no signature, so anyone could have written it. Servers should reject it.</Notice></div>}
          <div className="mt-6 grid gap-8 lg:grid-cols-2">
            <Part title="Contents" text={pretty(token.payloadText)} />
            <div className="flex flex-col gap-8">
              <Part title="Header" text={pretty(token.headerText)} />
              <section>
                <h2 className="mb-3 text-xl font-semibold">Check the signature</h2>
                {kind === "secret" && <><Input label={`Secret for ${token.header.alg}`} value={key} onChange={(e) => setKey(e.target.value)} className="font-mono" autoComplete="off" spellCheck={false} /><Switch label="The secret is Base64" checked={b64} onChange={setB64} /></>}
                {kind === "public" && <TextArea label={`Public key for ${token.header.alg}`} value={key} onChange={(e) => setKey(e.target.value)} placeholder="-----BEGIN PUBLIC KEY-----" className="min-h-28 font-mono text-[14px]" spellCheck={false} />}
                {!kind && <p className="text-soft">“{String(token.header.alg)}” signatures can’t be checked here.</p>}
                {check && (check.ok ? <p role="status" className="mt-2 bg-lime px-4 py-3 font-medium text-on-lime" data-testid="jwt-ok">{check.message}</p> : <div className="mt-2"><Notice tone="error">{check.message}</Notice></div>)}
              </section>
            </div>
          </div>
          <section className="mt-10">
            <h2 className="mb-2 text-xl font-semibold">In plain words</h2>
            <dl className="border-t">{Object.keys(NAMES).filter((k) => k in token.payload).map((k) => {
              const t = ["exp", "nbf", "iat"].includes(k) ? time(k) : null;
              const d = t === null ? null : new Date(t * 1000);
              return <div key={k} className="grid gap-x-8 border-b py-3 sm:grid-cols-[220px_1fr]"><dt className="font-medium">{NAMES[k]} <span className="font-mono text-sm font-normal text-soft">{k}</span></dt><dd className="break-words">{d && !Number.isNaN(d.getTime()) ? `${d.toLocaleString("en", { dateStyle: "long", timeStyle: "medium" })}, ${ago(t! - now)}` : typeof token.payload[k] === "string" ? token.payload[k] as string : JSON.stringify(token.payload[k])}</dd></div>;
            })}</dl>
          </section>
        </>
      )}
    </div>
  );
}

function Part({ title, text }: { title: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="min-w-0">
      <div className="mb-2 flex min-h-11 items-center justify-between"><h2 className="text-xl font-semibold">{title}</h2><Button variant="ghost" onClick={async () => { setCopied(await copyText(text)); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button></div>
      <pre tabIndex={0} aria-label={title} className="max-h-[420px] overflow-auto border bg-panel p-4 font-mono text-[14px] leading-relaxed break-all whitespace-pre-wrap">{text}</pre>
    </section>
  );
}
