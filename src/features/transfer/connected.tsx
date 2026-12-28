"use client";
import { ArrowDownLeft, ArrowUpRight, Check, Copy, Download, FolderOpen, Plus, Send, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Progress, Switch, TextArea } from "@/components/ui/controls";
import { FileName } from "@/features/preview/file-name";
import { usePageDrop } from "@/hooks/use-file-drop";
import { copyText, saveFile } from "@/lib/download";
import { errorText, JobWorker } from "@/lib/job-worker";
import { usePreview } from "@/stores/preview";
import { useTransfer, type TransferItem } from "@/stores/transfer";
import type { ZipJob, ZipResult } from "@/types/zip";
import { formatBytes, formatDuration, plural } from "@/utils/format";
import { zipWorker } from "@/workers/create";
import { MAX_TEXT } from "./protocol";

const base = (p: string) => p.split("/").pop()!;

/** iPhones only put photos in the library through the share sheet. */
async function saveItem(i: TransferItem) {
  const { markSaved } = useTransfer.getState();
  if (/iPhone|iPad/.test(navigator.userAgent)) {
    const file = new File([i.blob!], base(i.name), { type: i.blob!.type });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return markSaved(i.id); } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
  }
  saveFile(i.blob!, base(i.name));
  markSaved(i.id);
}

export function Connected({ offline }: { offline?: boolean }) {
  const s = useTransfer();
  const input = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [zipping, setZipping] = useState<number | null>(null);
  const [zipError, setZipError] = useState("");
  const over = usePageDrop((f) => { if (!offline) s.sendFiles(f); });
  const live = s.items.some((i) => i.state === "active" || i.state === "waiting");
  const unsaved = s.items.filter((i) => i.way === "in" && i.state === "done" && !i.saved);

  useEffect(() => {
    if (!live && !unsaved.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [live, unsaved.length]);

  // Phones cut the connection when the screen turns off, so keep it on while files move.
  useEffect(() => {
    if (!live || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const get = () => { if (document.visibilityState === "visible") navigator.wakeLock.request("screen").then((l) => { if (over) void l.release(); else lock = l; }, () => {}); };
    get();
    document.addEventListener("visibilitychange", get);
    return () => { over = true; document.removeEventListener("visibilitychange", get); void lock?.release(); };
  }, [live]);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const f = Array.from(e.target.files ?? []); if (f.length) s.sendFiles(f); e.target.value = ""; };
  const saveAll = async () => {
    setZipError("");
    const list = unsaved;
    const worker = new JobWorker<ZipJob, ZipResult>(zipWorker);
    setZipping(0);
    try {
      const r = await worker.run({ op: "zip", level: 0, files: list.map((i) => ({ path: i.name, file: new File([i.blob!], base(i.name)) })) }, setZipping);
      if (r.op === "zip") { saveFile(r.blob, "from-fluxdrop.zip"); list.forEach((i) => s.markSaved(i.id)); }
    } catch (e) { setZipError(errorText(e)); } finally { worker.dispose(); setZipping(null); }
  };

  return (
    <div>
      {!offline && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <svg viewBox="0 0 152 137" className="h-16 w-auto shrink-0 overflow-visible sm:h-20" aria-hidden="true">
              <path data-half="a" d="M21 0H152L116 40H66L39 70H0Z" className="fill-ink dark:fill-lime" /><path data-half="b" d="M64 57H131L61 137H11L49 94H19Z" className="fill-ink dark:fill-lime" />
            </svg>
            <div>
              <h1 className="text-[28px] leading-tight font-semibold sm:text-[40px]" data-testid="connected">Connected to {s.peerName}</h1>
              <p className="mt-1 text-soft">Both screens should say <strong className="font-mono font-medium text-ink" data-testid="phrase">{s.phrase}</strong></p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="quiet"><Link href="/tools/screen-share/">Share screen</Link></Button>
            <Button asChild variant="quiet"><Link href="/tools/notepad/">Write together</Link></Button>
            <Button variant="outline" onClick={s.disconnect}>Disconnect</Button>
          </div>
        </div>
      )}

      {s.asking.map((a) => (
        <div key={a.batch} role="alert" className="on-lime mb-6 flex flex-wrap items-center justify-between gap-4 bg-lime p-5 text-on-lime sm:p-6">
          <div className="min-w-0">
            <p className="font-display text-2xl font-semibold tracking-tight">{s.peerName} wants to send {plural(a.files.length, "file")}</p>
            <p className="mt-1 break-words">{a.files.slice(0, 3).map((f) => base(f.name)).join(", ")}{a.files.length > 3 && ` and ${a.files.length - 3} more`}. {formatBytes(a.files.reduce((n, f) => n + f.size, 0))}.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="ink" size="lg" onClick={() => void s.respond(a.batch, true)}>Accept</Button>
            <Button variant="outline" size="lg" className="border-on-lime hover:bg-on-lime/10" onClick={() => void s.respond(a.batch, false)}>Decline</Button>
          </div>
        </div>
      ))}
      {!offline && s.error && <div className="mb-6"><Notice tone="error">{s.error}</Notice></div>}

      <div className={offline ? "" : "grid gap-10 lg:grid-cols-2"}>
        {!offline && (
          <section aria-label="Send">
            <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="send-input" onChange={pick} />
            <input ref={folder} type="file" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick} {...{ webkitdirectory: "" }} />
            <div className={`flex min-h-[240px] flex-col justify-end gap-5 border border-dashed border-line-strong p-6 sm:p-8 ${over ? "bg-lime text-on-lime" : "bg-panel"}`}>
              <p className="font-display text-[28px] leading-tight font-semibold tracking-tight">{over ? "Let go to send" : "Drop files to send"}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="lg" onClick={() => input.current?.click()}><Plus />Choose files</Button>
                <Button size="lg" variant="outline" className="max-sm:hidden" onClick={() => folder.current?.click()}><FolderOpen />Choose a folder</Button>
              </div>
            </div>
            <form className="mt-6" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { s.sendText(text); setText(""); } }}>
              <TextArea label="Send text or a link" value={text} maxLength={MAX_TEXT} onChange={(e) => setText(e.target.value)} className="min-h-24" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit(); }} />
              <Button type="submit" variant="quiet" className="mt-2" disabled={!text.trim()}><Send />Send text</Button>
            </form>
            <div className="mt-4 border-t pt-2"><Switch label={`Accept everything from ${s.peerName}`} hint="Until you disconnect" checked={s.autoAccept} onChange={s.setAutoAccept} /></div>
          </section>
        )}

        <section aria-label="Activity">
          <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-semibold">{offline ? "From your last connection" : "Activity"}</h2>
            <div className="flex gap-2">
              {unsaved.length > 1 && <Button onClick={saveAll} disabled={zipping !== null}><Download />{zipping !== null ? "Packing…" : `Save ${unsaved.length} as ZIP`}</Button>}
              {(s.items.length > 0 || s.messages.length > 0) && !live && !unsaved.length && <Button variant="ghost" onClick={s.clearFinished}>Clear</Button>}
            </div>
          </div>
          {zipError && <Notice tone="error">{zipError}</Notice>}
          {!s.items.length && !s.messages.length && <p className="border-t py-6 text-soft">Files and text from either device show up here.</p>}
          {s.messages.length > 0 && <ul className="border-t">{[...s.messages].reverse().map((m) => <TextRow key={m.id} text={m.text} mine={m.way === "out"} />)}</ul>}
          {s.items.length > 0 && <ul className="border-t">{s.items.slice(0, 300).map((i) => <ItemRow key={i.id} i={i} />)}</ul>}
          {s.items.length > 300 && <p className="mt-3 text-soft">and {s.items.length - 300} more</p>}
        </section>
      </div>
    </div>
  );
}

function TextRow({ text, mine }: { text: string; mine: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <li className="flex items-start gap-3 border-b py-3">
      {mine ? <ArrowUpRight className="mt-0.5 size-5 shrink-0 text-soft" aria-label="Sent" /> : <ArrowDownLeft className="mt-0.5 size-5 shrink-0" aria-label="Received" />}
      <p className="max-h-60 min-w-0 grow overflow-y-auto break-words whitespace-pre-wrap" data-testid={mine ? "text-out" : "text-in"}>{text}</p>
      <Button variant="ghost" size="icon" aria-label="Copy text" onClick={async () => setCopied(await copyText(text))}>{copied ? <Check /> : <Copy />}</Button>
    </li>
  );
}

function ItemRow({ i }: { i: TransferItem }) {
  const cancel = useTransfer((s) => s.cancel);
  const preview = () => {
    const ready = useTransfer.getState().items.filter((x) => x.way === "in" && x.state === "done" && x.blob);
    usePreview.getState().open(ready.map((x) => ({ name: x.name, blob: x.blob!, save: () => void saveItem(x) })), ready.findIndex((x) => x.id === i.id));
  };
  const seconds = i.startedAt ? (performance.now() - i.startedAt) / 1000 : 0;
  const speed = seconds > 0.5 ? i.done / seconds : 0;
  return (
    <li className="border-b py-3" data-state={i.state} data-way={i.way}>
      <div className="flex min-h-11 items-center gap-3">
        {i.way === "out" ? <ArrowUpRight className="size-5 shrink-0 text-soft" aria-label="Sending" /> : <ArrowDownLeft className="size-5 shrink-0" aria-label="Receiving" />}
        <div className="min-w-0 grow">
          {i.state === "done" && i.blob ? <FileName name={i.name} blob={i.blob} className="font-medium" onOpen={preview} /> : <p className="truncate font-medium">{i.name}</p>}
          <p className="text-sm text-soft">
            {i.state === "active" ? <span className="font-mono">{formatBytes(i.done)} of {formatBytes(i.size)}{speed > 0 && `, ${formatBytes(speed)}/s, ${formatDuration((i.size - i.done) / speed)} left`}</span>
              : `${formatBytes(i.size)}${i.state === "done" ? (i.way === "out" ? ", delivered" : i.saved ? ", saved" : ", ready to save") : `. ${i.note ?? "Waiting"}`}`}
          </p>
        </div>
        {i.state === "done" && i.blob && <Button variant={i.saved ? "ghost" : "main"} onClick={() => void saveItem(i)} aria-label={`Save ${i.name}`}><Download />{i.saved ? "Again" : "Save"}</Button>}
        {(i.state === "active" || i.state === "waiting") && <Button variant="ghost" size="icon" aria-label={`Cancel ${i.name}`} onClick={() => cancel(i.id)}><X /></Button>}
      </div>
      {i.state === "active" && <div className="mt-2"><Progress value={i.size ? i.done / i.size : 1} label={`${i.name} progress`} /></div>}
    </li>
  );
}
