"use client";
import { FileName } from "@/features/preview/file-name";
import { usePreview } from "@/stores/preview";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Progress, Segmented } from "@/components/ui/controls";
import { kindOf } from "@/config/tools";
import { pathOf } from "@/hooks/use-file-drop";
import { useJobWorker } from "@/hooks/use-job-worker";
import { saveFile } from "@/lib/download";
import { errorText, isAbort } from "@/lib/job-worker";
import type { ZipJob, ZipResult } from "@/types/zip";
import { formatBytes, plural, splitName } from "@/utils/format";
import { zipWorker } from "@/workers/create";
import { FileList } from "../shared/file-list";
import { FilePicker } from "../shared/file-picker";
import { ResultActions } from "../shared/result-actions";
import { Workbench } from "../shared/tool-page";
import { useToolFiles } from "../shared/use-tool-files";

export function ZipTool() {
  const tool = useToolFiles("any");
  const worker = useJobWorker<ZipJob, ZipResult>(zipWorker);
  const only = tool.files.length === 1 && kindOf(tool.files[0]!.file) === "zip" ? tool.files[0]! : null;
  const [level, setLevel] = useState<"6" | "0">("6");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [inside, setInside] = useState<{ path: string; blob: Blob }[] | null>(null);

  useEffect(() => {
    setInside(null); setError(""); setProgress(null);
    if (!only) return;
    setProgress(0);
    worker.run({ op: "unzip", file: only.file }, setProgress)
      .then((r) => { if (r.op === "unzip") setInside(r.files); }, (e) => { if (!isAbort(e)) setError(errorText(e)); })
      .finally(() => setProgress(null));
    return () => worker.dispose();
  }, [only?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tool.files.length) return <FilePicker tool={tool} what="files or a ZIP" folder />;

  if (only) {
    return (
      <Workbench
        controls={
          <>
            <p className="text-lg">{inside ? `${plural(inside.length, "file")}, ${formatBytes(inside.reduce((n, f) => n + f.blob.size, 0))} unpacked.` : error ? "Nothing was unpacked." : "Looking inside…"}</p>
            {inside && inside.length > 0 && <ResultActions label={inside.length > 1 ? "Save all again as one ZIP" : "Save file"} outputs={inside.map((f) => ({ blob: f.blob, name: f.path.split("/").pop()! }))} zipName={`${splitName(only.file.name)[0]}-files.zip`} />}
            <div className="flex flex-col gap-2"><FilePicker tool={tool} what="files" compact /><Button variant="ghost" onClick={tool.clear}>Start over</Button></div>
          </>
        }
      >
        <h2 className="mb-3 truncate text-xl font-semibold">{only.file.name}</h2>
        {progress !== null && <Progress value={progress} label="Unpacking" />}
        {error && <Notice tone="error">{error}</Notice>}
        {inside && (
          <ul className="border-t">
            {inside.slice(0, 500).map((f, i) => (
              <li key={f.path} className="flex min-h-13 items-center gap-3 border-b">
                <FileName name={f.path} blob={f.blob} onOpen={() => usePreview.getState().open(inside.map((x) => ({ name: x.path, blob: x.blob, save: () => saveFile(x.blob, x.path.split("/").pop()!) })), i)} />
                <span className="font-mono text-sm text-soft">{formatBytes(f.blob.size)}</span>
                <Button variant="ghost" size="icon" aria-label={`Save ${f.path}`} onClick={() => saveFile(f.blob, f.path.split("/").pop()!)}><Download /></Button>
              </li>
            ))}
          </ul>
        )}
        {inside && inside.length > 500 && <p className="mt-3 text-soft">Showing the first 500 files. Saving includes all of them.</p>}
      </Workbench>
    );
  }

  return (
    <Workbench
      controls={
        <>
          <Segmented label="Method" value={level} onChange={setLevel} options={[{ value: "6", label: "Smaller" }, { value: "0", label: "Faster" }]} />
          {progress !== null && <Progress value={progress} label="Packing" />}
          <ResultActions label="Save ZIP" preview={false} prepare={async () => {
            setProgress(0);
            try {
              const r = await worker.run({ op: "zip", level: Number(level) as 0 | 6, files: tool.files.map(({ file }) => ({ file, path: pathOf(file) })) }, setProgress);
              if (r.op !== "zip") return [];
              const first = pathOf(tool.files[0]!.file);
              return [{ blob: r.blob, name: `${first.includes("/") ? first.split("/")[0] : tool.files.length === 1 ? splitName(first)[0] : "files"}.zip` }];
            } finally { setProgress(null); }
          }} />
          <p className="text-sm text-soft">ZIP files aren’t locked. To protect one, continue to Encrypt a file.</p>
        </>
      }
    >
      <FileList files={tool.files} remove={tool.remove} />
      <div className="mt-4"><FilePicker tool={tool} what="files" compact /></div>
    </Workbench>
  );
}
