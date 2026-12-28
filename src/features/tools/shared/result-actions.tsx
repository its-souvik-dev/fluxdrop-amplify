"use client";
import { ArrowRight, Download, Eye, Send } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/controls";
import { toolsFor } from "@/config/tools";
import { saveFile } from "@/lib/download";
import { errorText, JobWorker } from "@/lib/job-worker";
import { previewKind } from "@/lib/preview/kind";
import { usePreview } from "@/stores/preview";
import { useTransfer } from "@/stores/transfer";
import { useTray } from "@/stores/tray";
import type { ZipJob, ZipResult } from "@/types/zip";
import { uniqueNames } from "@/utils/format";
import { zipWorker } from "@/workers/create";

export interface Output { blob: Blob; name: string }

/** Save, send, or carry the result into the next tool. */
export function ResultActions({ label = "Save", outputs, prepare, busy, disabled, zipName = "fluxdrop.zip", preview = true }: {
  label?: string; outputs?: Output[]; prepare?: () => Promise<Output[]>; busy?: boolean; disabled?: boolean; zipName?: string;
  /** Set to false when `prepare` makes something that can't be shown. */
  preview?: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const queue = useTransfer((s) => s.queue);
  const replace = useTray((s) => s.replace);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [next, setNext] = useState<File[] | null>(null);

  const withFiles = (use: (files: File[]) => void | Promise<void>) => async () => {
    setWorking(true);
    setError("");
    try {
      const list = outputs ?? (await prepare!());
      const names = uniqueNames(list.map((o) => o.name));
      if (list.length) await use(list.map((o, i) => new File([o.blob], names[i]!, { type: o.blob.type })));
    } catch (e) {
      if (!(e instanceof DOMException)) setError(errorText(e));
    } finally {
      setWorking(false);
    }
  };
  const save = withFiles(async (files) => {
    if (files.length === 1) return saveFile(files[0]!, files[0]!.name);
    const worker = new JobWorker<ZipJob, ZipResult>(zipWorker);
    try {
      const res = await worker.run({ op: "zip", files: files.map((file) => ({ path: file.name, file })), level: 0 });
      if (res.op === "zip") saveFile(res.blob, zipName);
    } finally { worker.dispose(); }
  });
  const canPreview = outputs ? outputs.some((o) => previewKind(o.name, o.blob.type) !== "none") : preview;
  const off = disabled || busy || working;
  const followUps = next ? toolsFor(next).filter((t) => !path.includes(t.slug)).slice(0, 6) : [];

  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" onClick={save} disabled={off} data-testid="save"><Download />{working || busy ? "Working…" : label}</Button>
      {canPreview && <Button variant="outline" disabled={off} onClick={withFiles((f) => usePreview.getState().open(f.map((file) => ({ name: file.name, blob: file, save: () => saveFile(file, file.name) }))))}><Eye />Preview</Button>}
      <Button variant="outline" disabled={off} onClick={withFiles((f) => { queue(f); router.push("/drop/"); })}><Send />Send</Button>
      {next ? (
        <ul className="mt-1 border-y">
          {followUps.map((t) => (
            <li key={t.slug} className="border-b last:border-0">
              <button className="flex min-h-11 w-full items-center justify-between text-left text-[15px] hover:underline" onClick={() => { replace(next); router.push(`/tools/${t.slug}/`); }}>{t.name}<ArrowRight className="size-4" /></button>
            </li>
          ))}
        </ul>
      ) : (
        <Button variant="ghost" disabled={off} onClick={withFiles((f) => setNext(f))}>Continue in another tool</Button>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
