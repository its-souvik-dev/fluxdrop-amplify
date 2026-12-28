"use client";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { openPdf } from "@/lib/pdf-preview";
import { errorText } from "@/lib/job-worker";

export function usePdf(file: File | undefined) {
  const [state, set] = useState<{ doc?: PDFDocumentProxy; error?: string }>({});
  useEffect(() => {
    set({});
    if (!file) return;
    let live = true;
    let doc: PDFDocumentProxy | undefined;
    openPdf(file).then((d) => { doc = d; if (live) set({ doc: d }); else void d.loadingTask.destroy(); }, (e) => live && set({ error: errorText(e) }));
    return () => { live = false; void doc?.loadingTask.destroy(); };
  }, [file]);
  return state;
}

/** Draws a page only once it scrolls near the screen, so long documents stay light. */
export function PageThumb({ doc, index, turn = 0 }: { doc: PDFDocumentProxy; index: number; turn?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = host.current!;
    let stop = false;
    let task: { cancel: () => void } | undefined;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      try {
        const page = await doc.getPage(index + 1);
        if (stop || !canvas.current) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 360 / Math.max(base.width, base.height) });
        canvas.current.width = viewport.width;
        canvas.current.height = viewport.height;
        const render = page.render({ canvas: canvas.current, viewport });
        task = render;
        await render.promise;
        if (!stop) setReady(true);
      } catch { /* The page went away, or can't be drawn. The number still identifies it. */ }
    }, { rootMargin: "300px" });
    io.observe(el);
    return () => { stop = true; io.disconnect(); task?.cancel(); };
  }, [doc, index]);
  return (
    <div ref={host} className="grid aspect-square place-items-center overflow-hidden p-2">
      <canvas ref={canvas} className="max-h-full max-w-full bg-white shadow-[0_0_0_1px_var(--line-strong)] transition-transform" style={{ transform: `rotate(${turn}deg)`, opacity: ready ? 1 : 0.2 }} aria-hidden="true" />
    </div>
  );
}
