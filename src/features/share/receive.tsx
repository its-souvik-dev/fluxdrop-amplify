"use client";
import { Check, Copy, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Progress } from "@/components/ui/controls";
import { FileName } from "@/features/preview/file-name";
import type { SharedFile } from "@/lib/cloud";
import { copyText, saveFile } from "@/lib/download";
import { errorText, JobWorker } from "@/lib/job-worker";
import { usePreview } from "@/stores/preview";
import { useShare } from "@/stores/share";
import type { ZipJob, ZipResult } from "@/types/zip";
import { formatBytes, plural } from "@/utils/format";
import { zipWorker } from "@/workers/create";

const SIDE = "flex h-full min-h-[300px] flex-col justify-center gap-5 p-6 pt-12 sm:p-10 lg:pl-14";
const base = (p: string) => p.split("/").pop()!;
const Problem = ({ children }: { children: string }) => <p role="alert" className="max-w-[44ch] bg-[#111613] px-4 py-3 text-[#f4f5f0]">{children}</p>;

export function Receive() {
  const { found, opened, busy, receiveError, look, unlock, leave } = useShare();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  if (found && opened) return <Files />;
  return (
    <div className="slip">
      <div className="slip-a flex flex-col justify-center gap-4 bg-panel p-6 sm:p-10">
        <h1 className="text-[34px] leading-tight font-semibold sm:text-[44px]">{found ? "These files have a password" : "Got a code?"}</h1>
        <p className="max-w-[42ch] text-lg text-soft">{found ? "The person who sent them chose it. FluxDrop doesn’t have a copy." : "Type the six digits from the person sending. You’ll see what’s there before anything downloads."}</p>
        {found && <Button variant="quiet" className="self-start" onClick={leave}>Use another code</Button>}
      </div>
      <div className="slip-b on-lime bg-lime text-on-lime">
        {found ? (
          <form key="p" className={SIDE} onSubmit={(e) => { e.preventDefault(); void unlock(password); }}>
            <div className="max-w-[380px] [&_input]:border-on-lime [&_input]:bg-white [&_input]:text-on-lime"><Input label="Password" type="password" autoComplete="off" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <Button type="submit" variant="ink" size="lg" className="self-start" disabled={busy || !password}>{busy ? "Opening…" : "Open"}</Button>
            {receiveError && <Problem>{receiveError}</Problem>}
          </form>
        ) : (
          <form key="c" className={SIDE} onSubmit={(e) => { e.preventDefault(); void look(code.replace(/\D/g, "")); }}>
            <div className="max-w-[380px] [&_input]:h-16 [&_input]:border-on-lime [&_input]:bg-white [&_input]:font-mono [&_input]:text-[34px] [&_input]:text-on-lime">
              <Input label="Six-digit code" inputMode="numeric" autoComplete="off" maxLength={9} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} />
            </div>
            <Button type="submit" variant="ink" size="lg" className="self-start" disabled={busy || code.replace(/\D/g, "").length !== 6}>{busy ? "Looking…" : "Find files"}</Button>
            {receiveError && <Problem>{receiveError}</Problem>}
          </form>
        )}
      </div>
    </div>
  );
}

function Files() {
  const { found, opened, receiving, blobs, receiveError, fetchFiles, stop, leave } = useShare();
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState("");
  const list = opened!.files;
  const files = list.map((f, i) => ({ f, i })).filter((x) => !x.f.text);
  const message = list.findIndex((f) => f.text);

  // A message on its own has nothing to save, so it opens straight away.
  const onlyText = !files.length;
  useEffect(() => { if (onlyText) void fetchFiles(); }, [onlyText, fetchFiles]);

  const save = async (i: number) => {
    const f = list[i]!, blob = blobs![i]!;
    const file = new File([blob], base(f.name), { type: f.type });
    if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name === "AbortError") return; saveFile(blob, base(f.name)); }
    } else saveFile(blob, base(f.name));
    setSaved((s) => new Set(s).add(i));
  };
  const preview = (n: number) => usePreview.getState().open(files.map(({ f, i }) => ({ name: f.name, blob: blobs![i]!, save: () => void save(i) })), n);
  const saveAll = async () => {
    const worker = new JobWorker<ZipJob, ZipResult>(zipWorker);
    setZipping(true); setZipError("");
    try {
      const r = await worker.run({ op: "zip", level: 0, files: files.map(({ f, i }) => ({ path: f.name, file: new File([blobs![i]!], base(f.name)) })) });
      if (r.op === "zip") { saveFile(r.blob, "from-fluxdrop.zip"); setSaved(new Set(files.map((x) => x.i))); }
    } catch (e) { setZipError(errorText(e)); } finally { worker.dispose(); setZipping(false); }
  };

  return (
    <>
      <div className="slip">
        <div className="slip-a flex flex-col bg-panel p-6 sm:p-10">
          <h1 className="text-[34px] leading-tight font-semibold sm:text-[44px]" data-testid="found">{onlyText ? "A message for you" : plural(files.length, "file")}</h1>
          {!onlyText && <p className="mt-1 text-soft">{formatBytes(opened!.size)}. Available until {new Date(found!.expires).toLocaleString(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" })}.</p>}
          {files.length > 0 && (
            <ul className="mt-5 max-h-[340px] overflow-y-auto border-y">
              {files.slice(0, 300).map(({ f, i }, n) => (
                <li key={i} className="flex min-h-14 items-center gap-3 border-b last:border-0">
                  <FileName name={f.name} blob={blobs?.[i]} onOpen={() => preview(n)} />
                  <span className="shrink-0 font-mono text-sm text-soft">{formatBytes(f.size)}</span>
                  {blobs && <Button variant={saved.has(i) ? "ghost" : "main"} aria-label={`Save ${f.name}`} onClick={() => void save(i)}>{saved.has(i) ? <Check /> : <Download />}{saved.has(i) ? "Saved" : "Save"}</Button>}
                </li>
              ))}
              {files.length > 300 && <li className="py-3 text-soft">and {files.length - 300} more, all in the ZIP</li>}
            </ul>
          )}
          {message >= 0 && blobs && <Message blob={blobs[message]!} file={list[message]!} />}
        </div>
        <div className="slip-b on-lime bg-lime text-on-lime">
          <div className={SIDE}>
            {receiving ? (
              <>
                <h2 className="font-display text-[64px] leading-none font-semibold tracking-tight">{Math.floor(receiving.progress * 100)}%</h2>
                <div className="max-w-[380px] [&_.bar]:bg-on-lime/20 [&_.bar>i]:bg-on-lime"><Progress value={receiving.progress} label="Download" /></div>
                <p className="text-lg" role="status">Downloading and decrypting.</p>
                <Button variant="outline" className="self-start border-on-lime hover:bg-on-lime/10" onClick={stop}>Stop</Button>
              </>
            ) : blobs ? (
              <>
                <h2 className="text-[34px] leading-tight font-semibold" role="status" data-testid="arrived">{onlyText ? "That’s all of it" : files.length === 1 ? "It’s here. Now save it" : "They’re here. Now save them"}</h2>
                {!onlyText && <p className="max-w-[34ch] text-lg">Choose a name to look at it first.</p>}
                {files.length > 1 && <Button variant="ink" size="lg" className="self-start" disabled={zipping} onClick={() => void saveAll()}><Download />{zipping ? "Packing…" : "Save all as ZIP"}</Button>}
              </>
            ) : (
              <>
                <h2 className="text-[34px] leading-tight font-semibold">{onlyText ? "Opening…" : "Is this what you expected?"}</h2>
                {!onlyText && <p className="max-w-[34ch] text-lg">Only open files from people you know.</p>}
                <Button variant="ink" size="lg" className="self-start" onClick={() => void fetchFiles()}><Download />{onlyText ? "Open message" : "Download"}</Button>
              </>
            )}
            {(receiveError || zipError) && <Problem>{receiveError || zipError}</Problem>}
          </div>
        </div>
      </div>
      <Button className="mt-6" variant="outline" onClick={leave}>Use another code</Button>
    </>
  );
}

function Message({ blob, file }: { blob: Blob; file: SharedFile }) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { void blob.slice(0, 1_000_000).text().then(setText); }, [blob]);
  return (
    <div className="mt-6">
      <p className="max-h-72 overflow-y-auto border-y py-4 break-words whitespace-pre-wrap" data-testid="message">{text}</p>
      <Button variant="quiet" className="mt-3" aria-label={`Copy ${file.name}`} onClick={async () => setCopied(await copyText(text))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
    </div>
  );
}
