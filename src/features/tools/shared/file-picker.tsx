"use client";
import { Plus } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/controls";
import { cn } from "@/utils/cn";
import type { ToolFiles } from "./use-tool-files";

export function FilePicker({ tool, accept, what, multiple = true, compact, folder }: {
  tool: Pick<ToolFiles, "add" | "over" | "skippedNote">; accept?: string; what: string; multiple?: boolean; compact?: boolean; folder?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => { tool.add(e.target.files ?? []); e.target.value = ""; };
  return (
    <>
      <input ref={input} type="file" accept={accept} multiple={multiple} className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="tool-input" onChange={onChange} />
      {folder && <input ref={folderInput} type="file" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onChange} {...{ webkitdirectory: "" }} />}
      {compact ? (
        <Button variant="quiet" onClick={() => input.current?.click()}><Plus />Add more</Button>
      ) : (
        <div className={cn("flex min-h-[340px] flex-col items-start justify-end gap-5 border border-dashed border-line-strong bg-panel p-6 transition-colors sm:p-10", tool.over && "border-solid bg-lime text-on-lime")}>
          <div>
            <p className="font-display text-[28px] leading-tight font-semibold tracking-tight sm:text-[34px]">{tool.over ? "Let go to add" : `Drop ${what} here`}</p>
            <p className={cn("mt-2 text-soft", tool.over && "text-on-lime")}>Or paste from your clipboard. Nothing is uploaded.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={() => input.current?.click()}><Plus />Choose {multiple ? "files" : "a file"}</Button>
            {folder && <Button size="lg" variant="outline" onClick={() => folderInput.current?.click()}>Choose a folder</Button>}
          </div>
        </div>
      )}
      {tool.skippedNote && <div className="mt-3"><Notice>{tool.skippedNote}</Notice></div>}
    </>
  );
}
