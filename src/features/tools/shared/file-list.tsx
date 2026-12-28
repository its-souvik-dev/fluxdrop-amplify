"use client";
import { ArrowDown, ArrowUp, Eye, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FileThumb } from "@/features/preview/file-name";
import { previewKind } from "@/lib/preview/kind";
import { usePreview } from "@/stores/preview";
import type { TrayFile } from "@/stores/tray";
import { formatBytes } from "@/utils/format";

export function FileList({ files, remove, move, detail }: { files: TrayFile[]; remove: (id: string) => void; move?: (id: string, by: number) => void; detail?: (f: TrayFile) => ReactNode }) {
  return (
    <ol className="border-t">
      {files.map((f, i) => (
        <li key={f.id} className="flex min-h-16 items-center gap-2 border-b py-2 sm:gap-3">
          {move && <span className="w-7 shrink-0 font-mono text-soft">{i + 1}</span>}
          <FileThumb name={f.file.name} blob={f.file} />
          <div className="min-w-0 grow">
            <p className="truncate font-medium">{f.file.name}</p>
            <p className="text-sm text-soft">{formatBytes(f.file.size)}{detail?.(f)}</p>
          </div>
          {previewKind(f.file.name, f.file.type) !== "none" && <Button variant="ghost" size="icon" aria-label={`Preview ${f.file.name}`} onClick={() => usePreview.getState().open(files.map((x) => ({ name: x.file.name, blob: x.file })), i)}><Eye /></Button>}
          {move && (
            <>
              <Button variant="ghost" size="icon" disabled={i === 0} aria-label={`Move ${f.file.name} up`} onClick={() => move(f.id, -1)}><ArrowUp /></Button>
              <Button variant="ghost" size="icon" disabled={i === files.length - 1} aria-label={`Move ${f.file.name} down`} onClick={() => move(f.id, 1)}><ArrowDown /></Button>
            </>
          )}
          <Button variant="ghost" size="icon" aria-label={`Remove ${f.file.name}`} onClick={() => remove(f.id)}><X /></Button>
        </li>
      ))}
    </ol>
  );
}
