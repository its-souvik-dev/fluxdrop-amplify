"use client";
import { Eye } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { previewKind, typed } from "@/lib/preview/kind";
import { cn } from "@/utils/cn";
import { splitName } from "@/utils/format";

const LABEL = "grid size-11 shrink-0 place-items-center overflow-hidden rounded-[4px] border bg-raised font-mono text-[13px] text-soft";

/** PDFs take turns, so a long list doesn't open them all at once. */
let turn: Promise<unknown> = Promise.resolve();
async function firstPage(blob: Blob): Promise<Blob | null> {
  const { openPdf } = await import("@/lib/pdf-preview");
  const doc = await openPdf(blob);
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 132 / Math.min(base.width, base.height) });
    if (viewport.width * viewport.height > 1e6) return null;
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    return await new Promise((r) => canvas.toBlob(r));
  } finally { void doc.loadingTask.destroy(); }
}

/** A small picture of the file, made once it's on screen. */
export function FileThumb({ name, blob }: { name: string; blob?: Blob }) {
  const host = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const kind = previewKind(name, blob?.type);
    if (!blob || !(kind === "image" ? blob.size < 40e6 : kind === "pdf" && blob.size < 25e6)) return;
    let live = true, made: string | undefined;
    const show = (b: Blob | null) => { if (live && b) setUrl(made = URL.createObjectURL(b)); };
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      if (kind === "image") show(typed(blob, name));
      else turn = turn.then(async () => { if (live) show(await firstPage(blob)); }).catch(() => { /* The file's ending still says what it is. */ });
    });
    io.observe(host.current!);
    return () => { live = false; io.disconnect(); if (made) URL.revokeObjectURL(made); setUrl(undefined); };
  }, [blob, name]);
  return (
    <span ref={host} className={LABEL} aria-hidden="true">
      {url ? <img src={url} alt="" className="size-full object-cover object-top" onError={() => setUrl(undefined)} /> : splitName(name.split("/").pop()!)[1].slice(0, 4) || "file"}
    </span>
  );
}

/** A file's picture and name. Choosing it opens the preview. */
export function FileName({ name, blob, onOpen, className }: { name: string; blob?: Blob; onOpen?: () => void; className?: string }) {
  const kind = previewKind(name, blob?.type);
  const text = <><FileThumb name={name} blob={blob} /><span className="min-w-0 truncate">{name}</span></>;
  if (!blob || !onOpen || kind === "none") return <span className={cn("flex min-w-0 grow items-center gap-3 py-1", className)}>{text}</span>;
  return (
    <button type="button" onClick={onOpen} aria-label={`Preview ${name}`} title="Preview" className={cn("group flex min-w-0 grow items-center gap-3 py-1 text-left underline-offset-4 hover:underline", className)}>
      {text}<Eye className="size-[18px] shrink-0 text-soft group-hover:text-ink" aria-hidden="true" />
    </button>
  );
}
