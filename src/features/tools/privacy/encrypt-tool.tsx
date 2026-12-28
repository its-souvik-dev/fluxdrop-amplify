"use client";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice, Progress } from "@/components/ui/controls";
import { useJobWorker } from "@/hooks/use-job-worker";
import { copyText } from "@/lib/download";
import { errorText, isAbort } from "@/lib/job-worker";
import type { CryptJob } from "@/types/crypt";
import { formatBytes } from "@/utils/format";
import { cryptWorker } from "@/workers/create";
import { FilePicker } from "../shared/file-picker";
import { ResultActions, type Output } from "../shared/result-actions";
import { Workbench } from "../shared/tool-page";
import { useToolFiles } from "../shared/use-tool-files";

export function EncryptTool() {
  const tool = useToolFiles("any");
  const f = tool.files[0];
  const worker = useJobWorker<CryptJob, Blob>(cryptWorker);
  const [locked, setLocked] = useState<boolean | null>(null);
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [output, setOutput] = useState<Output | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLocked(null); setOutput(null); setError(""); setPass(""); setAgain("");
    if (!f) return;
    let live = true;
    f.file.slice(0, 21).text().then((t) => live && setLocked(t === "age-encryption.org/v1"), () => live && setLocked(false));
    return () => { live = false; };
  }, [f?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setOutput(null); setError(""); setCopied(false); }, [pass]);

  if (!f) return <FilePicker tool={tool} what="a file to lock or open" multiple={false} />;
  if (locked === null) return null;
  const ready = locked ? pass.length > 0 : pass.length >= 8 && (show || pass === again);

  const run = async () => {
    setError("");
    setProgress(0);
    try {
      const blob = await worker.run({ op: locked ? "decrypt" : "encrypt", file: f.file, passphrase: pass }, setProgress);
      setOutput({ blob, name: locked ? f.file.name.replace(/\.age$/i, "") || "opened-file" : `${f.file.name}.age` });
    } catch (e) { if (!isAbort(e)) setError(errorText(e)); } finally { setProgress(null); }
  };
  const suggest = async () => {
    const { makePassphrase } = await import("@/lib/random");
    setPass(makePassphrase(6, "-", false, false).value);
    setShow(true);
  };

  return (
    <Workbench
      controls={
        output ? (
          <>
            <Notice>{locked ? "Opened." : "Locked."} <span className="break-all font-mono text-sm">{output.name}</span></Notice>
            <ResultActions label={locked ? "Save opened file" : "Save locked file"} outputs={[output]} />
            {!locked && <p className="text-sm text-soft">Share the passphrase separately, for example by phone. Nobody can recover it if it’s lost.</p>}
          </>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (ready) void run(); }}>
            <div className="relative">
              <Input label="Passphrase" type={show ? "text" : "password"} value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="off" spellCheck={false} className="pr-12" hint={locked ? undefined : "At least 8 characters. Longer is much stronger."} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide passphrase" : "Show passphrase"} className="absolute top-[30px] right-0 grid size-11 place-items-center">{show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}</button>
            </div>
            {!locked && !show && <Input label="Repeat passphrase" type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="off" hint={again && again !== pass ? "These don’t match yet." : undefined} />}
            {!locked && (
              <div className="flex gap-2">
                <Button variant="quiet" className="grow" onClick={suggest}>Suggest one</Button>
                {show && pass && <Button variant="quiet" className="grow" onClick={async () => setCopied(await copyText(pass))}>{copied ? "Copied" : "Copy"}</Button>}
              </div>
            )}
            {progress !== null && <Progress value={progress} label={locked ? "Opening" : "Locking"} />}
            <Button type="submit" size="lg" disabled={!ready || progress !== null}>{progress !== null ? "Working…" : locked ? "Open file" : "Lock file"}</Button>
            {error && <Notice tone="error">{error}</Notice>}
          </form>
        )
      }
    >
      <div className="flex min-h-[340px] flex-col justify-between border bg-panel p-6 sm:p-10">
        <p className="text-soft">{locked ? "Locked file" : "Ready to lock"}</p>
        <div>
          <h2 className="text-[28px] leading-tight font-semibold break-words sm:text-[34px]">{f.file.name}</h2>
          <p className="mt-2 font-mono text-soft">{formatBytes(f.file.size)}</p>
          <Button className="mt-6" variant="quiet" onClick={() => tool.remove(f.id)}>Choose another file</Button>
        </div>
      </div>
      {!locked && <p className="mt-3 max-w-[70ch] text-sm text-soft">Locked files use the open age format, so they can also be opened with other age apps. The file name isn’t hidden.</p>}
    </Workbench>
  );
}
