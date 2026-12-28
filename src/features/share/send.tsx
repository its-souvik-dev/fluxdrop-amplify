"use client";
import { Check, Copy, FolderOpen, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice, Progress, TextArea } from "@/components/ui/controls";
import { Qr } from "@/components/ui/qr";
import { FileName } from "@/features/preview/file-name";
import { usePageDrop } from "@/hooks/use-file-drop";
import { MAX_SHARE } from "@/lib/cloud";
import { copyText } from "@/lib/download";
import { usePreview } from "@/stores/preview";
import { useShare } from "@/stores/share";
import { useTransfer } from "@/stores/transfer";
import { cn } from "@/utils/cn";
import { formatBytes, plural } from "@/utils/format";

const H1 = "text-[34px] leading-tight font-semibold sm:text-[44px]";
const SIDE = "flex h-full min-h-[300px] flex-col justify-center gap-5 p-6 pt-12 sm:p-10 lg:pl-14";
const LIGHT = "[&_input]:border-on-lime [&_input]:bg-white [&_input]:text-on-lime";

export function Send() {
  const files = useTransfer((s) => s.outbox);
  const { sending, ticket, sendError, send, stop } = useShare();
  const [password, setPassword] = useState("");
  const [locked, setLocked] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const add = (more: File[]) => { if (!sending && !ticket && more.length) useTransfer.setState((s) => ({ outbox: [...s.outbox, ...more] })); };
  const over = usePageDrop(add);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { add(Array.from(e.target.files ?? [])); e.target.value = ""; };
  const size = files.reduce((n, f) => n + f.size, 0);
  const big = size > MAX_SHARE;

  useEffect(() => {
    if (!sending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [sending]);

  if (ticket) return <Ready onDone={() => { setPassword(""); setLocked(false); setText(""); }} />;
  return (
    <>
      <div className="slip">
        <div className={cn("slip-a flex flex-col p-6 sm:p-10", over ? "bg-raised" : "bg-panel")}>
          <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="share-input" onChange={pick} />
          <input ref={folder} type="file" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick} {...{ webkitdirectory: "" }} />
          <h1 className={H1}>{over ? "Let go to add them" : files.length ? plural(files.length, "file") : "Drop files to send"}</h1>
          {files.length ? (
            <ul className="mt-5 max-h-[250px] overflow-y-auto border-y">
              {files.slice(0, 200).map((f, i) => (
                <li key={i} className="flex min-h-12 items-center gap-3 border-b last:border-0">
                  <FileName name={f.name} blob={f} onOpen={() => usePreview.getState().open(files.map((x) => ({ name: x.name, blob: x })), i)} />
                  <span className="shrink-0 font-mono text-sm text-soft">{formatBytes(f.size)}</span>
                  <Button variant="ghost" size="icon" disabled={!!sending} aria-label={`Remove ${f.name}`} onClick={() => useTransfer.getState().unqueue(i)}><X /></Button>
                </li>
              ))}
              {files.length > 200 && <li className="py-3 text-soft">and {files.length - 200} more</li>}
            </ul>
          ) : <p className="mt-2 max-w-[40ch] text-lg text-soft">Up to 1 GB. The other person types a six-digit code, now or any time in the next 24 hours.</p>}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant={files.length ? "quiet" : "main"} size={files.length ? "md" : "lg"} disabled={!!sending} onClick={() => input.current?.click()}><Plus />{files.length ? "Add more" : "Choose files"}</Button>
            <Button variant={files.length ? "ghost" : "outline"} size={files.length ? "md" : "lg"} disabled={!!sending} className="max-sm:hidden" onClick={() => folder.current?.click()}><FolderOpen />{files.length ? "Add a folder" : "Choose a folder"}</Button>
          </div>
          <div className="mt-auto pt-8 lg:max-w-[86%]"><TextArea label={files.length ? "Add a message" : "Or send text"} value={text} maxLength={200_000} disabled={!!sending} onChange={(e) => setText(e.target.value)} className="min-h-20" /></div>
        </div>
        <div className="slip-b on-lime bg-lime text-on-lime">
          {sending ? (
            <div className={SIDE}>
              <h2 className="font-display text-[64px] leading-none font-semibold tracking-tight">{Math.floor(sending.progress * 100)}%</h2>
              <div className="max-w-[380px] [&_.bar]:bg-on-lime/20 [&_.bar>i]:bg-on-lime"><Progress value={sending.progress} label="Upload" /></div>
              <p className="text-lg" role="status">Encrypting and uploading. Keep this page open.</p>
              <Button variant="outline" className="self-start border-on-lime hover:bg-on-lime/10" onClick={stop}>Stop</Button>
            </div>
          ) : (
            <form className={SIDE} onSubmit={(e) => { e.preventDefault(); void send(files, text, locked ? password : ""); }}>
              <h2 className="text-[34px] leading-tight font-semibold">Get a code</h2>
              <label className="flex min-h-11 items-center gap-3 text-lg"><input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} className="size-5 shrink-0 accent-[#111613] [color-scheme:light]" />Add a password</label>
              {locked && <div className={cn("max-w-[380px]", LIGHT)}><Input label="Password" type="text" autoComplete="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} hint={<span className="text-on-lime">Tell them separately. It can’t be recovered.</span>} /></div>}
              <Button type="submit" variant="ink" size="lg" className="self-start" disabled={(!files.length && !text.trim()) || big || (locked && !password)}>Upload and get code</Button>
              {big && <p role="alert" className="bg-[#111613] px-4 py-3 text-[#f4f5f0]">That’s {formatBytes(size)}. Codes work up to 1 GB. Nearby has no limit.</p>}
              {sendError && <p role="alert" className="bg-[#111613] px-4 py-3 text-[#f4f5f0]">{sendError}</p>}
            </form>
          )}
        </div>
      </div>
      <p className="mt-5 max-w-[80ch] text-soft">This stores your files on Cloudflare for up to 24 hours, encrypted. Without a password, anyone with the code can open them, and so could whoever runs the service. With a password, only someone who knows it can.</p>
    </>
  );
}

function Ready({ onDone }: { onDone: () => void }) {
  const { ticket, sendError, removeNow, another } = useShare();
  const [copied, setCopied] = useState("");
  if (!ticket) return null;
  const link = `${location.origin}/drop/#get=${ticket.code}`;
  const copy = async (what: string, value: string) => { if (await copyText(value)) setCopied(what); };
  return (
    <>
      <div className="slip">
        <div className="slip-a flex flex-col justify-center gap-6 bg-panel p-6 sm:p-10">
          <h1 className={H1}>Ready to collect</h1>
          <p className="font-mono text-[clamp(48px,11vw,92px)] leading-none font-medium tracking-tight" data-testid="share-code" data-code={ticket.code} aria-label={ticket.code.split("").join(" ")}>{ticket.code.slice(0, 3)}<span className="inline-block w-[0.3em]" />{ticket.code.slice(3)}</p>
          <p className="max-w-[42ch] text-soft">On the other device, open FluxDrop, choose Share, then Receive files. It works until {new Date(ticket.expires).toLocaleString(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" })}, and you can close this page.{ticket.locked && " They’ll need the password too."}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void copy("code", ticket.code)}>{copied === "code" ? <Check /> : <Copy />}{copied === "code" ? "Copied" : "Copy code"}</Button>
            <Button variant="quiet" onClick={() => void copy("link", link)}>{copied === "link" ? <Check /> : <Copy />}{copied === "link" ? "Copied" : "Copy link"}</Button>
          </div>
        </div>
        <div className="slip-b on-lime bg-lime text-on-lime">
          <div className="flex h-full flex-col items-start justify-center gap-4 p-6 pt-12 sm:p-10 lg:pl-20">
            <h2 className="text-2xl font-semibold">Or scan this</h2>
            <Qr text={link} label="Link to collect these files" className="max-w-[290px]" />
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button size="lg" onClick={() => { another(); onDone(); }}>Send something else</Button>
        <Button size="lg" variant="outline" onClick={() => void removeNow()}>Delete {ticket.count === 1 ? "it" : "them"} now</Button>
      </div>
      {sendError && <div className="mt-4"><Notice tone="error">{sendError}</Notice></div>}
    </>
  );
}
