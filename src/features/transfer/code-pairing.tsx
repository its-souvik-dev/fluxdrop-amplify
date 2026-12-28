"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/controls";
import { useTransfer } from "@/stores/transfer";

const H1 = "mb-6 text-[34px] leading-tight font-semibold sm:text-[44px]";
const SIDE = "flex h-full min-h-[260px] flex-col justify-center p-6 pt-12 sm:p-10 lg:pl-14";

/** Pairing by six digits, for devices without a camera or on different networks. */
export function CodePairing() {
  const { phase, code, error, host, showCode, enterCode, disconnect } = useTransfer();
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const [trying, setTrying] = useState(false);
  if (phase === "checking") return <Check />;

  const connecting = phase === "connecting";
  const go = async () => {
    setTrying(true); setProblem("");
    try { await enterCode(typed); } catch (e) { setProblem((e as Error).message); } finally { setTrying(false); }
  };
  return (
    <>
      <h1 className={H1}>Connect with a code</h1>
      <div className="slip">
        <div className="slip-a flex flex-col justify-center gap-6 bg-panel p-6 sm:p-10">
          <h2 className="text-[28px] leading-tight font-semibold">Type this on the other device</h2>
          {error ? <div role="alert"><p className="mb-4 max-w-[44ch] text-lg">{error}</p><Button onClick={() => void showCode()}>Get a new code</Button></div>
            : code ? <p className="font-mono text-[clamp(48px,11vw,92px)] leading-none font-medium tracking-tight" data-testid="my-code" data-code={code} aria-label={code.split("").join(" ")}>{code.slice(0, 3)}<span className="inline-block w-[0.3em]" />{code.slice(3)}</p>
            : <div className="h-[clamp(48px,11vw,92px)] w-full max-w-[400px] animate-pulse bg-raised" role="status" aria-label={connecting ? "Connecting" : "Getting a code"} />}
          <p className="max-w-[44ch] text-soft">Open FluxDrop there, choose Share, Nearby, then Use a six-digit code. The code works once and lasts five minutes. Keep this page open.</p>
        </div>
        <div className="slip-b on-lime bg-lime text-on-lime">
          {connecting ? (
            <div className={SIDE}>
              <h2 className="text-[34px] leading-tight font-semibold" role="status">Connecting…</h2>
              <p className="mt-2 text-lg">Looking for a direct way to the other device.</p>
              <Button variant="outline" className="mt-6 self-start border-on-lime hover:bg-on-lime/10" onClick={disconnect}>Stop</Button>
            </div>
          ) : (
            <form className={SIDE} onSubmit={(e) => { e.preventDefault(); void go(); }}>
              <h2 className="text-[34px] leading-tight font-semibold">Or type theirs</h2>
              <div className="mt-5 flex max-w-[380px] flex-wrap items-end gap-3 [&_input]:border-on-lime [&_input]:bg-white [&_input]:font-mono [&_input]:text-2xl [&_input]:text-on-lime">
                <div className="min-w-[180px] grow"><Input label="Code on the other device" value={typed} inputMode="numeric" autoComplete="off" maxLength={9} onChange={(e) => { setTyped(e.target.value.replace(/[^\d ]/g, "")); setProblem(""); }} /></div>
                <Button type="submit" variant="ink" disabled={trying || typed.replace(/\D/g, "").length !== 6}>{trying ? "Checking…" : "Connect"}</Button>
              </div>
              {problem && <p role="alert" className="mt-4 bg-[#111613] px-4 py-3 text-[#f4f5f0]">{problem}</p>}
            </form>
          )}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[70ch] text-soft">Cloudflare introduces the two devices, so it sees their internet addresses and when they connected. It never gets your files or messages. Those go straight between the devices, encrypted.</p>
        <Button variant="quiet" onClick={() => void host()}>Use QR codes instead</Button>
      </div>
    </>
  );
}

/** Codes are short enough to guess, so a person checks who is on the other end before anything is shared. */
function Check() {
  const { phrase, peerName, confirmed, confirmWords, rejectWords } = useTransfer();
  return (
    <>
      <h1 className={H1}>Are the words the same?</h1>
      <div className="slip">
        <div className="slip-a flex flex-col justify-center gap-5 bg-panel p-6 sm:p-10">
          <h2 className="text-soft">This device says</h2>
          <p className="font-display text-[clamp(32px,6vw,56px)] leading-[1.08] font-semibold tracking-tight" data-testid="check-words">{phrase.split(" ").map((w) => <span key={w} className="block">{w}</span>)}</p>
        </div>
        <div className="slip-b on-lime bg-lime text-on-lime">
          <div className={SIDE}>
            {confirmed ? (
              <>
                <h2 className="text-[34px] leading-tight font-semibold" role="status">Now confirm on the other one</h2>
                <p className="mt-2 max-w-[34ch] text-lg">Sharing starts once both devices agree.</p>
                <Button variant="outline" className="mt-6 self-start border-on-lime hover:bg-on-lime/10" onClick={rejectWords}>Stop</Button>
              </>
            ) : (
              <>
                <h2 className="text-[34px] leading-tight font-semibold">Look at the other device</h2>
                <p className="mt-2 max-w-[36ch] text-lg">It should show the same three words. If it doesn’t, someone else typed your code.</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button variant="ink" size="lg" onClick={confirmWords}>They match</Button>
                  <Button variant="outline" size="lg" className="border-on-lime hover:bg-on-lime/10" onClick={rejectWords}>They don’t</Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <p className="mt-5 max-w-[80ch] text-soft">The other device calls itself {peerName}. Nothing has been shared yet.</p>
    </>
  );
}
