"use client";
import { gsap } from "gsap";
import { Camera, Check, ClipboardPaste, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CameraScanner } from "@/components/ui/camera-scanner";
import { Input, Notice } from "@/components/ui/controls";
import { Qr } from "@/components/ui/qr";
import { copyText } from "@/lib/download";
import { decodeSignal } from "@/lib/signal";
import { useTransfer } from "@/stores/transfer";
import { formatBytes, plural } from "@/utils/format";
import { INTRODUCER } from "@/config/introducer";
import { CodePairing } from "./code-pairing";
import { Connected } from "./connected";

const CHANNEL = "fluxdrop-codes";

export function DropPage() {
  const phase = useTransfer((s) => s.phase);
  const outbox = useTransfer((s) => s.outbox);
  const items = useTransfer((s) => s.items);
  const messages = useTransfer((s) => s.messages);
  const [relayed, setRelayed] = useState<"sending" | "sent" | "none" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const { next } = useTransfer.getState();
    if (phase === "connected" && next) { useTransfer.setState({ next: null }); router.push(next); }
  }, [phase, router]);

  // Codes scanned with a phone's own camera app arrive as a link.
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = async (e) => {
      if (typeof e.data?.code !== "string" || useTransfer.getState().phase !== "offering") return;
      try { await useTransfer.getState().read(e.data.code); channel.postMessage({ ok: true }); } catch { /* Meant for another tab. */ }
    };
    const open = () => {
      const code = /^#c=([\w-]+)$/.exec(location.hash)?.[1];
      if (!code) return false;
      history.replaceState(null, "", location.pathname);
      let type = "offer";
      try { type = decodeSignal(code).type; } catch { /* read() below explains it. */ }
      if (type === "offer") {
        useTransfer.getState().read(code).catch((e: Error) => useTransfer.setState({ phase: "idle", error: e.message }));
        return true;
      }
      // A reply belongs to the tab that is waiting for it.
      if (useTransfer.getState().phase === "offering") { void useTransfer.getState().read(code); return true; }
      setRelayed("sending");
      const ask = new BroadcastChannel(CHANNEL);
      const t = setTimeout(() => { setRelayed("none"); ask.close(); }, 1500);
      ask.onmessage = (e) => { if (e.data?.ok) { clearTimeout(t); setRelayed("sent"); ask.close(); } };
      ask.postMessage({ code });
      return true;
    };
    const s = useTransfer.getState();
    if (!open() && s.phase === "idle" && !s.error) void s.host();
    const onHash = () => void open();
    addEventListener("hashchange", onHash);
    return () => { removeEventListener("hashchange", onHash); channel.close(); };
  }, []);

  useEffect(() => {
    if (phase !== "connected" || !root.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-half=a]", { x: -28, y: -10, duration: 0.55, ease: "back.out(2)" });
      gsap.from("[data-half=b]", { x: 28, y: 10, duration: 0.55, ease: "back.out(2)" });
    }, root);
    return () => ctx.revert();
  }, [phase]);

  if (relayed) {
    return (
      <div className="max-w-[620px]">
        <h1 className="mb-4 text-[34px] leading-tight font-semibold sm:text-[44px]">{relayed === "sent" ? "Go back to your other tab" : relayed === "sending" ? "Connecting…" : "Scan this code from FluxDrop"}</h1>
        <p className="mb-6 text-lg text-soft">{relayed === "sent" ? "The code was passed to the FluxDrop tab that was waiting for it." : relayed === "none" ? "This is a reply code. Open FluxDrop on the device that showed the first code, and use Scan their code there." : ""}</p>
        {relayed === "none" && <Button onClick={() => { setRelayed(null); void useTransfer.getState().host(); }}>Start a new connection</Button>}
      </div>
    );
  }

  return (
    <div ref={root}>
      {phase === "connected" ? <Connected /> : (
        <>
          <Pairing />
          {outbox.length > 0 && <p className="mt-6 text-lg" data-testid="outbox">{plural(outbox.length, "file")} ready to send, {formatBytes(outbox.reduce((n, f) => n + f.size, 0))}. {outbox.length === 1 ? "It goes" : "They go"} as soon as you connect.</p>}
          {(items.length > 0 || messages.length > 0) && <div className="mt-12"><Connected offline /></div>}
        </>
      )}
    </div>
  );
}

function Pairing() {
  const { phase, via, link, error, host, read, showCode } = useTransfer();
  const [scanning, setScanning] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState(false);
  const busy = useRef(false);

  useEffect(() => { setScanning(false); setPasting(false); setProblem(""); setPasted(""); setCopied(false); }, [phase]);

  const take = async (text: string) => {
    if (busy.current) return;
    busy.current = true;
    try { await read(text); setProblem(""); } catch (e) { setProblem((e as Error).message); } finally { busy.current = false; }
  };

  if (phase === "ended" || phase === "idle") {
    return (
      <div className="max-w-[680px]">
        <h1 className="text-[34px] leading-tight font-semibold sm:text-[44px]">{phase === "ended" ? "Disconnected" : "Connect another device"}</h1>
        {error && <div className="mt-5"><Notice tone={/disconnected\.$/.test(error) ? "plain" : "error"}>{error}</Notice></div>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button size="lg" onClick={() => void (via === "code" ? showCode() : host())}>{via === "code" ? "Get a new code" : "Connect a device"}</Button>
          {via === "code" && <Button size="lg" variant="outline" onClick={() => void host()}>Use QR codes</Button>}
        </div>
      </div>
    );
  }

  if (via === "code") return <CodePairing />;

  const replying = phase === "answering";
  return (
    <>
      <h1 className="mb-6 text-[34px] leading-tight font-semibold sm:text-[44px]">{replying ? "Now show this code back" : "Connect another device"}</h1>
      <div className="slip">
        <div className="slip-a flex flex-col justify-center gap-6 bg-panel p-6 sm:p-10">
          <div>
            <h2 className="text-[28px] leading-tight font-semibold">{replying ? "The first device scans this" : "Scan this first"}</h2>
            <p className="mt-2 max-w-[44ch] text-soft">{replying ? "On the other device, choose Scan their code and point it here." : "Use the other phone’s or tablet’s camera app. It opens FluxDrop and shows a code back."}</p>
          </div>
          <div className="flex flex-col items-start gap-4">
            <div className="w-full max-w-[330px]">
              {link ? <Qr text={link} ecc="L" label={replying ? "Reply code for the other device to scan" : "Connection code for the other device to scan"} className="border" /> : <div className="aspect-square animate-pulse border bg-raised" aria-label="Making a code" role="status" />}
            </div>
            <Button variant="quiet" disabled={!link} data-testid="copy-link" data-link={link} onClick={async () => setCopied(await copyText(link))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy link"}</Button>
          </div>
        </div>

        <div className="slip-b on-lime bg-lime text-on-lime">
          {phase === "connecting" ? (
            <div className="flex h-full min-h-[260px] flex-col justify-center p-6 pt-12 sm:p-10 lg:pl-14">
              <h2 className="text-[34px] leading-tight font-semibold" role="status">Connecting…</h2>
              <p className="mt-2 text-lg">Finding the other device on your network.</p>
            </div>
          ) : replying ? (
            <div className="flex h-full min-h-[260px] flex-col justify-center p-6 pt-12 sm:p-10 lg:pl-14">
              <h2 className="text-[34px] leading-tight font-semibold" role="status">Waiting for the scan</h2>
              <p className="mt-2 max-w-[32ch] text-lg">Keep this page open. It connects by itself.</p>
              <Button variant="outline" className="mt-6 self-start border-on-lime hover:bg-on-lime/10" onClick={host}>Start over</Button>
            </div>
          ) : (
            <div className="flex h-full min-h-[320px] flex-col justify-center p-6 pt-12 sm:p-10 lg:pl-14">
              {scanning ? (
                <>
                  <CameraScanner onText={take} className="aspect-[4/3] w-full" />
                  <Button variant="ink" className="mt-3 self-start" onClick={() => setScanning(false)}>Stop camera</Button>
                </>
              ) : (
                <>
                  <h2 className="text-[34px] leading-tight font-semibold">Then scan theirs</h2>
                  <p className="mt-2 max-w-[32ch] text-lg">The other device shows a code back. Hold it up to this camera.</p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Button variant="ink" size="lg" onClick={() => { setProblem(""); setScanning(true); }}><Camera />Scan their code</Button>
                    <Button variant="outline" size="lg" className="border-on-lime hover:bg-on-lime/10" onClick={() => setPasting(!pasting)} aria-expanded={pasting}><ClipboardPaste />Paste a code</Button>
                  </div>
                  {pasting && (
                    <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void take(pasted); }}>
                      <div className="grow text-on-lime [&_input]:border-on-lime [&_input]:bg-white [&_input]:text-on-lime [&_input]:placeholder:text-[#525c55]"><Input label="Code or link from the other device" value={pasted} onChange={(e) => setPasted(e.target.value)} autoComplete="off" spellCheck={false} /></div>
                      <Button type="submit" variant="ink" disabled={!pasted.trim()}>Connect</Button>
                    </form>
                  )}
                </>
              )}
              {problem && <p role="alert" className="mt-4 bg-[#111613] px-4 py-3 text-[#f4f5f0]">{problem}</p>}
            </div>
          )}
        </div>
      </div>
      <p className="mt-5 max-w-[80ch] text-soft">Both devices need to be on the same Wi-Fi or hotspot. They connect straight to each other: with QR codes no server introduces them, and it works without internet once FluxDrop is saved on both.</p>
      {INTRODUCER && !replying && phase !== "connecting" && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
          <div><h2 className="text-xl font-semibold">Different networks, or no camera?</h2><p className="mt-1 max-w-[62ch] text-soft">Type six digits instead. This asks Cloudflare to introduce the devices. It sees their internet addresses, but never your files.</p></div>
          <Button variant="outline" size="lg" onClick={() => void showCode()}>Use a six-digit code</Button>
        </div>
      )}
    </>
  );
}

