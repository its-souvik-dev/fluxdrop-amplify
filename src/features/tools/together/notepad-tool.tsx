"use client";
import { Check, Copy, Plus, QrCode, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice } from "@/components/ui/controls";
import { Qr } from "@/components/ui/qr";
import { INTRODUCER } from "@/config/introducer";
import { copyText } from "@/lib/download";
import { useLiveNote } from "@/stores/live-note";
import { useNotes } from "@/stores/notes";
import { useTransfer } from "@/stores/transfer";
import { cn } from "@/utils/cn";
import { plural } from "@/utils/format";
import { ConnectButton } from "./connect-first";
import { NoteEditor } from "./note-editor";

export function NotepadTool() {
  const { list, live, error, load, create, remove, share, unshare } = useNotes();
  const { phase, peerName } = useTransfer();
  const room = useLiveNote();
  const [id, setId] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);

  useEffect(() => {
    load();
    const read = () => {
      const code = /^#note=(\d{6})$/.exec(location.hash)?.[1];
      if (!code || !INTRODUCER) return;
      history.replaceState(null, "", location.pathname);
      useLiveNote.getState().join(code);
    };
    read();
    addEventListener("hashchange", read);
    return () => { removeEventListener("hashchange", read); useLiveNote.getState().pause(); };
  }, [load]);
  // A note shared from the other device, or joined by code, opens by itself.
  useEffect(() => { if (live) setId(live); }, [live]);
  useEffect(() => { if (room.id && room.status === "live") setId(room.id); }, [room.id, room.status]);

  const current = list.find((n) => n.id === id) ?? null;
  const joining = room.status === "joining" && room.id !== id;
  const sorted = list.filter((n) => !(joining && n.id === room.id)).sort((a, b) => b.updated - a.updated);
  const pick = (next: string) => {
    setId(next);
    useLiveNote.setState({ error: "" });
    if (room.id && room.id !== next) room.pause();
    room.resume(next);
  };
  const here = current && room.id === current.id;

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
      <div className="order-2 lg:order-1">
        <Button className="mb-4 w-full max-lg:hidden" variant="outline" onClick={() => pick(create())}><Plus />New note</Button>
        {INTRODUCER && current && <div className="mb-8"><JoinForm small /></div>}
        {sorted.length > 0 && <h2 className="mb-2 text-lg font-semibold">On this device</h2>}
        <ul className={sorted.length ? "border-t" : ""}>
          {sorted.map((n) => (
            <li key={n.id} className="flex items-center border-b">
              {asking === n.id ? (
                <div className="flex grow flex-wrap items-center gap-2 py-2"><span className="w-full text-sm">Delete “{n.title}” from this device? This can’t be undone.</span>
                  <Button variant="outline" className="border-danger text-danger" onClick={() => { if (room.id === n.id) room.pause(); remove(n.id); setAsking(null); if (id === n.id) setId(null); }}>Delete</Button><Button variant="ghost" onClick={() => setAsking(null)}>Keep</Button></div>
              ) : (
                <>
                  <button onClick={() => pick(n.id)} aria-current={n.id === id} className={cn("min-h-12 min-w-0 grow truncate text-left hover:underline hover:underline-offset-4", n.id === id ? "font-medium" : "text-soft")}>{n.title}{(n.id === live || n.room) && <span className="ml-2 bg-lime px-1.5 py-0.5 text-sm text-on-lime">Live</span>}</button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${n.title}`} onClick={() => setAsking(n.id)}><Trash2 /></Button>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="order-1 min-w-0 lg:order-2">
        {(error || room.error) && <div className="mb-4 grid gap-2">{error && <Notice tone="error">{error}</Notice>}{room.error && <Notice tone="error">{room.error}</Notice>}</div>}
        {current ? (
          <>
            {here ? <LivePanel owner={!!current.room?.token} code={current.room?.code} /> : (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p role="status" className="text-lg">{live === current.id ? `Typing together with ${peerName}` : "Only on this device"}</p>
                <div className="flex flex-wrap gap-2">
                  {phase !== "connected" ? null : live === current.id ? <Button variant="outline" onClick={unshare}>Stop sharing</Button> : <Button variant={INTRODUCER ? "outline" : "main"} onClick={() => share(current.id)}>Type together with {peerName}</Button>}
                  {INTRODUCER && <Button onClick={() => room.open(current.id)}><Users />Share with a code</Button>}
                  <Button variant="quiet" className="lg:hidden" onClick={() => pick(create())}><Plus />New</Button>
                </div>
              </div>
            )}
            <NoteEditor key={current.id} id={current.id} title={current.title} />
            {!INTRODUCER && phase !== "connected" && <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-5"><p className="max-w-[46ch] text-soft">Connect a nearby device to write in the same note at the same time.</p><ConnectButton back="/tools/notepad/">Connect a device</ConnectButton></div>}
          </>
        ) : (
          <div className={cn("grid border", INTRODUCER && "md:grid-cols-2")}>
            <div className="flex min-h-[320px] flex-col justify-end gap-5 bg-panel p-6 sm:p-8">
              <h2 className="text-[28px] leading-tight font-semibold sm:text-[34px]">{INTRODUCER ? "Write together" : sorted.length ? "Pick a note, or start one" : "Start a note"}</h2>
              <p className="max-w-[44ch] text-lg text-soft">{INTRODUCER ? "Start a live note and share its six-digit code. Everyone sees each change as it’s typed." : "Notes are saved in this browser. When a device is connected, you can both type in the same one."}</p>
              <div className="flex flex-wrap gap-2">
                {INTRODUCER && <Button size="lg" disabled={joining} onClick={() => { const n = create(); setId(n); room.open(n); }}><Users />Start a live note</Button>}
                <Button size="lg" variant={INTRODUCER ? "outline" : "main"} onClick={() => pick(create())}><Plus />{INTRODUCER ? "Private note" : "New note"}</Button>
              </div>
            </div>
            {INTRODUCER && <div className="on-lime flex min-h-[280px] flex-col justify-end bg-lime p-6 text-on-lime sm:p-8"><JoinForm /></div>}
          </div>
        )}
      </div>
    </div>
  );
}

function JoinForm({ small }: { small?: boolean }) {
  const { status, join } = useLiveNote();
  const [code, setCode] = useState("");
  const digits = code.replace(/\D/g, "");
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); join(digits); setCode(""); }}>
      {!small && <h2 className="text-[28px] leading-tight font-semibold sm:text-[34px]">Got a code?</h2>}
      <div className={small ? "" : "max-w-[320px] [&_input]:h-16 [&_input]:border-on-lime [&_input]:bg-white [&_input]:text-[32px] [&_input]:text-on-lime"}>
        <Input label={small ? "Join with a code" : "Six-digit code"} inputMode="numeric" autoComplete="off" maxLength={9} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} className="font-mono" />
      </div>
      <Button type="submit" size={small ? "md" : "lg"} variant={small ? "outline" : "ink"} className="self-start" disabled={digits.length !== 6 || status === "joining"}>{status === "joining" ? "Joining…" : "Join note"}</Button>
    </form>
  );
}

function LivePanel({ owner, code }: { owner: boolean; code?: string }) {
  const { status, people, name, setName, leave, end } = useLiveNote();
  const [copied, setCopied] = useState("");
  const [qr, setQr] = useState(false);
  const [ending, setEnding] = useState(false);
  const link = code ? `${location.origin}/tools/notepad/#note=${code}` : "";
  const copy = async (what: string, v: string) => { if (await copyText(v)) { setCopied(what); setTimeout(() => setCopied(""), 1500); } };
  return (
    <section aria-label="Live note" className="mb-4 border border-line-strong">
      <div className="on-lime flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-lime p-4 text-on-lime sm:px-6">
        <div>
          <p role="status" className="text-[15px] font-medium" data-testid="note-status" data-status={status}>{status === "live" ? `Live with ${plural(people.length, "person", "people")}` : status === "waiting" ? "Reconnecting. Keep writing, it will catch up" : "Getting a code…"}</p>
          {code && <p className="font-mono text-[40px] leading-tight font-medium tracking-tight" data-testid="note-code" data-code={code} aria-label={`Code ${code.split("").join(" ")}`}>{code.slice(0, 3)}<span className="inline-block w-[0.3em]" />{code.slice(3)}</p>}
        </div>
        {code && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ink" onClick={() => void copy("link", link)}>{copied === "link" ? <Check /> : <Copy />}{copied === "link" ? "Copied" : "Copy link"}</Button>
            <Button variant="outline" className="border-on-lime hover:not-disabled:bg-on-lime/10" aria-expanded={qr} onClick={() => setQr(!qr)}><QrCode />{qr ? "Hide QR" : "Show QR"}</Button>
          </div>
        )}
        {qr && code && <div className="w-full"><Qr text={link} label="Link to join this note" className="max-w-[240px]" /></div>}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 bg-panel p-4 sm:px-6">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div className="w-44"><Input label="Your name" value={name} maxLength={24} placeholder="Guest" autoComplete="off" onChange={(e) => setName(e.target.value)} /></div>
          <ul aria-label="People here" className="flex flex-wrap gap-x-4 gap-y-1 pb-2.5" data-testid="people">
            {people.map((p) => <li key={p.id} className="flex items-center gap-2 text-[15px]"><span aria-hidden="true" className="size-3 rounded-[2px]" style={{ background: p.color }} />{p.name}{p.me && " (you)"}</li>)}
          </ul>
        </div>
        {ending ? <div className="flex flex-wrap items-center gap-2"><span className="text-[15px]">End it for everyone? Each person keeps a copy.</span><Button variant="outline" className="border-danger text-danger" disabled={status !== "live"} onClick={end}>End note</Button><Button variant="ghost" onClick={() => setEnding(false)}>Cancel</Button></div>
          : <div className="flex gap-2"><Button variant="ghost" onClick={leave}>Leave</Button>{owner && <Button variant="outline" onClick={() => setEnding(true)}>End for everyone</Button>}</div>}
      </div>
      <p className="border-t bg-panel px-4 py-2.5 text-sm text-soft sm:px-6">Anyone with the code can read and change this note. It’s kept on Cloudflare until 24 hours after the last change, and it isn’t private from whoever runs the service.</p>
    </section>
  );
}
