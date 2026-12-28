"use client";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice, Progress } from "@/components/ui/controls";
import { useJobWorker } from "@/hooks/use-job-worker";
import { copyText } from "@/lib/download";
import { errorText, isAbort } from "@/lib/job-worker";
import type { Hashes } from "@/workers/hash.worker";
import { formatBytes } from "@/utils/format";
import { hashWorker } from "@/workers/create";
import { FilePicker } from "../shared/file-picker";
import { useToolFiles } from "../shared/use-tool-files";

export function ChecksumTool() {
  const tool = useToolFiles("any");
  const f = tool.files[0];
  const worker = useJobWorker<File, Hashes>(hashWorker);
  const [hashes, setHashes] = useState<Hashes | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [expected, setExpected] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    setHashes(null); setError(""); setProgress(0); setCopied("");
    if (!f) return;
    worker.run(f.file, setProgress).then(setHashes, (e) => { if (!isAbort(e)) setError(errorText(e)); });
    return () => worker.dispose();
  }, [f?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!f) return <FilePicker tool={tool} what="a file to check" multiple={false} />;
  // Publishers often write "HASH  filename", so look for the hash inside whatever was pasted.
  const wanted = expected.toLowerCase().match(/\b[0-9a-f]{32,128}\b/)?.[0];
  const match = hashes && wanted ? (Object.entries(hashes) as [keyof Hashes, string][]).find(([, h]) => h === wanted)?.[0] : undefined;

  return (
    <div className="max-w-[900px]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 text-xl font-semibold break-words">{f.file.name} <span className="font-mono text-base font-normal text-soft">{formatBytes(f.file.size)}</span></h2>
        <Button variant="quiet" onClick={() => tool.remove(f.id)}>Choose another file</Button>
      </div>
      <Input label="Checksum from the publisher" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="Paste it here to compare" className="font-mono" spellCheck={false} />
      <div className="mt-4 min-h-14">
        {hashes && expected && (match ? <p role="status" className="bg-lime px-4 py-3 text-lg font-medium text-on-lime" data-testid="match">Match. This file has the {match} checksum you pasted.</p>
          : <Notice tone="error">{wanted ? "No match. The file is damaged, a different version, or not from this publisher. Don’t open it if you’re unsure." : "That doesn’t look like a checksum. It should be 32 to 128 letters and numbers."}</Notice>)}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!hashes && !error && <Progress value={progress} label="Reading file" />}
      {hashes && (
        <dl className="mt-4 border-t">
          {(Object.entries(hashes) as [keyof Hashes, string][]).map(([name, value]) => (
            <div key={name} className="flex items-center gap-4 border-b py-3">
              <dt className="w-20 shrink-0 font-medium">{name}</dt>
              <dd className="min-w-0 grow font-mono text-sm break-all" data-hash={name}>{value}</dd>
              <Button variant="ghost" size="icon" aria-label={`Copy ${name}`} onClick={async () => { if (await copyText(value)) setCopied(name); }}>{copied === name ? <Check /> : <Copy />}</Button>
            </div>
          ))}
        </dl>
      )}
      {hashes && <p className="mt-3 text-sm text-soft">MD5 and SHA-1 can catch accidental damage, but not deliberate tampering. Prefer SHA-256.</p>}
    </div>
  );
}
