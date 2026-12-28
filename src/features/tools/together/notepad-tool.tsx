"use client";
import { Plus, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice } from "@/components/ui/controls";
import { INTRODUCER } from "@/config/introducer";
import { useLiveNote } from "@/stores/live-note";
import { blankNote, useNotes } from "@/stores/notes";
import { useTransfer } from "@/stores/transfer";
import { cn } from "@/utils/cn";
import { ConnectButton } from "./connect-first";
import { LiveNoteBar, SyncButton } from "./live-note-bar";
import { NoteEditor } from "./note-editor";

/** The time for today's notes, the date for older ones. */
const when = (t: number) => { const d = new Date(t); return d.toLocaleString(undefined, d.toDateString() === new Date().toDateString() ? { hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short" }); };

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
  // An empty note is used again, so they don't pile up.
  const fresh = () => blankNote() ?? create();
  const here = current && room.id === current.id;

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
      <div className="order-2 lg:order-1">
        {(current || sorted.length > 0) && <div className="flex min-h-14 items-center justify-between"><h2 className="text-lg font-semibold">Your notes</h2>{current && <Button variant="quiet" onClick={() => pick(fresh())}><Plus />New note</Button>}</div>}
        <ul className={sorted.length ? "border-t" : ""}>
          {sorted.map((n) => (
            <li key={n.id} className="flex items-center border-b">
              {asking === n.id ? (
                <div className="flex grow flex-wrap items-center gap-2 py-2"><span className="w-full text-sm">Delete “{n.title}” from this device? This can’t be undone.</span>
                  <Button variant="outline" className="border-danger text-danger" onClick={() => { if (room.id === n.id) room.pause(); remove(n.id); setAsking(null); if (id === n.id) setId(null); }}>Delete</Button><Button variant="ghost" onClick={() => setAsking(null)}>Keep</Button></div>
              ) : (
                <>
                  <button onClick={() => pick(n.id)} aria-current={n.id === id} className={cn("min-h-12 min-w-0 grow truncate text-left hover:underline hover:underline-offset-4", n.id === id ? "font-medium" : "text-soft")}>{n.title}{(n.id === live || n.room) && <span className="ml-2 bg-lime px-1.5 py-0.5 text-sm text-on-lime">Live</span>}</button>
                  <span className="shrink-0 pl-2 text-sm text-soft">{when(n.updated)}</span>
                  <Button variant="ghost" size="icon" className="-mr-2 text-soft hover:text-ink" aria-label={`Delete ${n.title}`} onClick={() => setAsking(n.id)}><Trash2 /></Button>
                </>
              )}
            </li>
          ))}
        </ul>
        {INTRODUCER && current && <div className="mt-8"><JoinForm small /></div>}
      </div>
      <div className="order-1 min-w-0 lg:order-2">
        {(error || room.error) && <div className="mb-4 grid gap-2">{error && <Notice tone="error">{error}</Notice>}{room.error && <Notice tone="error">{room.error}</Notice>}</div>}
        {current ? (
          <>
            <div className="border border-line-strong bg-panel">
              <NoteEditor key={current.id} id={current.id} title={current.title} bar={(copy) => here ? <LiveNoteBar id={current.id} owner={!!current.room?.token} code={current.room?.code} copy={copy} /> : (
                <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line-strong py-1.5 pr-1.5 pl-4">
                  <p role="status" className="text-[15px] text-soft">{live === current.id ? `Typing together with ${peerName}` : "Only on this device"}</p>
                  <div className="ml-auto flex flex-wrap items-center gap-1">
                    {phase !== "connected" ? null : live === current.id ? <Button variant="outline" onClick={unshare}>Stop sharing</Button> : <Button variant={INTRODUCER ? "outline" : "main"} onClick={() => share(current.id)}>Type together with {peerName}</Button>}
                    {copy}
                    {INTRODUCER && <SyncButton onClick={() => room.sync(current.id)} />}
                  </div>
                </div>
              )} />
            </div>
            {INTRODUCER && !here && live !== current.id && <p className="mt-3 max-w-[90ch] text-sm text-soft">Sync puts this note on Cloudflare and gives you a six-digit code. Open it with that code on your other devices, or share it, and every change shows up live.</p>}
            {here && <p className="mt-3 max-w-[90ch] text-sm text-soft">Anyone with the code can read and change this note. It’s kept on Cloudflare until 24 hours after the last change, and it isn’t private from whoever runs the service.</p>}
            {!INTRODUCER && phase !== "connected" && <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-5"><p className="max-w-[46ch] text-soft">Connect a nearby device to write in the same note at the same time.</p><ConnectButton back="/tools/notepad/">Connect a device</ConnectButton></div>}
          </>
        ) : (
          <div className={cn("grid border", INTRODUCER && "md:grid-cols-2")}>
            <div className="flex min-h-[320px] flex-col justify-end gap-5 bg-panel p-6 sm:p-8">
              <h2 className="text-[28px] leading-tight font-semibold sm:text-[34px]">{INTRODUCER ? "Write together" : sorted.length ? "Pick a note, or start one" : "Start a note"}</h2>
              <p className="max-w-[44ch] text-lg text-soft">{INTRODUCER ? "Start a live note and share its six-digit code. Everyone sees each change as it’s typed." : "Notes are saved in this browser. When a device is connected, you can both type in the same one."}</p>
              <div className="flex flex-wrap gap-2">
                {INTRODUCER && <Button size="lg" disabled={joining} onClick={() => { const n = fresh(); setId(n); room.open(n); }}><Users />Start a live note</Button>}
                <Button size="lg" variant={INTRODUCER ? "outline" : "main"} onClick={() => pick(fresh())}><Plus />{INTRODUCER ? "Private note" : "New note"}</Button>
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
  const submit = <Button type="submit" size={small ? "md" : "lg"} variant={small ? "outline" : "ink"} className="shrink-0 self-start" disabled={digits.length !== 6 || status === "joining"}>{status === "joining" ? "Joining…" : small ? "Join" : "Join note"}</Button>;
  if (small) return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); join(digits); setCode(""); }}>
      <div className="min-w-0 grow"><Input label="Join with a code" inputMode="numeric" autoComplete="off" maxLength={9} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} className="font-mono" /></div>
      <div>{submit}</div>
    </form>
  );
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); join(digits); setCode(""); }}>
      <h2 className="text-[28px] leading-tight font-semibold sm:text-[34px]">Got a code?</h2>
      <div className="max-w-[320px] [&_input]:h-16 [&_input]:border-on-lime [&_input]:bg-white [&_input]:text-[32px] [&_input]:text-on-lime">
        <Input label="Six-digit code" inputMode="numeric" autoComplete="off" maxLength={9} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} className="font-mono" />
      </div>
      {submit}
    </form>
  );
}
