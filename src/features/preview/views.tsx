"use client";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Segmented } from "@/components/ui/controls";
import { useObjectUrl } from "@/hooks/use-object-url";
import { errorText } from "@/lib/job-worker";
import { previewKind, typed } from "@/lib/preview/kind";
import { columnName } from "@/lib/preview/cells";
import type { Sheet } from "@/lib/preview/office";
import { readText } from "@/lib/preview/text";
import type { PreviewFile } from "@/stores/preview";
import { cn } from "@/utils/cn";

export interface ViewProps { file: PreviewFile; zoom: number; setZoom: (z: number) => void; setNote: (s: string) => void }

const Middle = ({ children }: { children: ReactNode }) => <div className="grid min-h-full place-items-center p-6">{children}</div>;
const Loading = () => <Middle><p role="status" className="text-soft">Opening…</p></Middle>;
const Sorry = ({ children }: { children: ReactNode }) => <Middle><div role="status" data-testid="no-preview" className="max-w-[46ch] text-center"><p className="font-display text-2xl font-semibold tracking-tight">No preview for this one</p><p className="mt-2 text-soft">{children}</p></div></Middle>;

/** Opens the file once and tidies up after itself. */
function useOpened<T>(file: PreviewFile, open: (blob: Blob) => Promise<T>) {
  const [state, set] = useState<{ value?: T; error?: string }>({});
  useEffect(() => {
    let live = true;
    set({});
    open(file.blob).then((value) => live && set({ value }), (e) => live && set({ error: errorText(e) }));
    return () => { live = false; };
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

/** The space there is to show things in. */
function useSpace() {
  const ref = useRef<HTMLDivElement>(null);
  const [space, set] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const box = ref.current!.parentElement!;
    const ro = new ResizeObserver(() => set({ w: box.clientWidth, h: box.clientHeight }));
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  return [ref, space] as const;
}

export function NoView({ file }: ViewProps) {
  return <Sorry>{/\.(doc|xls|ppt)$/i.test(file.name) ? "This is an older Office format that browsers can’t read." : "Browsers can’t show this kind of file."} You can still save it and open it in an app.</Sorry>;
}

export function ImageView({ file, zoom, setZoom, setNote }: ViewProps) {
  const [ref, space] = useSpace();
  const url = useObjectUrl(useMemo(() => typed(file.blob, file.name), [file]));
  const [size, setSize] = useState<{ w: number; h: number }>();
  const [bad, setBad] = useState(false);
  // Small pictures are shown up to twice their size, so icons don't turn to mush.
  const fit = size && space ? Math.min((space.w - 24) / size.w, (space.h - 24) / size.h, 2) : 0;
  if (bad) return <Sorry>This browser can’t draw this picture. It may be damaged, or a format like HEIC that only some browsers open.</Sorry>;
  return (
    <div ref={ref} className="grid min-h-full w-max min-w-full place-items-center p-3">
      {url && <img src={url} alt={file.name} data-testid="preview-image" draggable={false} onError={() => setBad(true)}
        onLoad={(e) => { const i = e.currentTarget, w = i.naturalWidth || 800, h = i.naturalHeight || 600; setSize({ w, h }); if (i.naturalWidth) setNote(`${w} × ${h}`); }}
        onClick={() => setZoom(zoom > 1 ? 1 : 2)}
        className={cn("checker max-w-none", zoom > 1 ? "cursor-zoom-out" : "cursor-zoom-in")} style={size && fit ? { width: size.w * fit * zoom, height: size.h * fit * zoom } : { opacity: 0, width: 1 }} />}
    </div>
  );
}

export function VideoView({ file }: ViewProps) {
  const url = useObjectUrl(useMemo(() => typed(file.blob, file.name), [file]));
  const [bad, setBad] = useState(false);
  if (bad) return <Sorry>This browser can’t play this video. You can still save it and open it in an app.</Sorry>;
  return <div className="absolute inset-0 bg-black">{url && <video src={url} controls playsInline className="size-full" onError={() => setBad(true)} />}</div>;
}

export function AudioView({ file }: ViewProps) {
  const url = useObjectUrl(useMemo(() => typed(file.blob, file.name), [file]));
  const [bad, setBad] = useState(false);
  if (bad) return <Sorry>This browser can’t play this sound. You can still save it and open it in an app.</Sorry>;
  return <Middle>{url && <audio src={url} controls className="w-[min(560px,80vw)]" onError={() => setBad(true)} />}</Middle>;
}

export function PdfView({ file, zoom, setNote }: ViewProps) {
  const [ref, space] = useSpace();
  const [state, set] = useState<{ doc?: PDFDocumentProxy; ratio?: number; error?: string }>({});
  useEffect(() => {
    let live = true, doc: PDFDocumentProxy | undefined;
    (async () => {
      const { openPdf } = await import("@/lib/pdf-preview");
      const d = await openPdf(file.blob);
      if (!live) return void d.loadingTask.destroy();
      doc = d;
      const v = (await d.getPage(1)).getViewport({ scale: 1 });
      if (live) { set({ doc: d, ratio: v.height / v.width }); setNote(`page 1 of ${d.numPages}`); }
    })().catch((e) => live && set({ error: errorText(e) }));
    return () => { live = false; void doc?.loadingTask.destroy(); };
  }, [file, setNote]);

  const { doc, ratio, error } = state;
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (!box || !doc) return;
    const on = () => {
      const middle = box.getBoundingClientRect().top + box.clientHeight / 2;
      const pages = ref.current!.children;
      let lo = 0, hi = pages.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (pages[m]!.getBoundingClientRect().bottom < middle) lo = m + 1; else hi = m; }
      setNote(`page ${lo + 1} of ${doc.numPages}`);
    };
    box.addEventListener("scroll", on, { passive: true });
    return () => box.removeEventListener("scroll", on);
  }, [doc, ref, setNote]);

  const width = space ? Math.floor(Math.min(space.w - 24, 1100) * zoom) : 0;
  return (
    <div ref={ref} className="flex min-h-full w-max min-w-full flex-col items-center gap-3 p-3">
      {error ? <div className="m-auto w-full max-w-[100vw]"><Sorry>{error}</Sorry></div> : !doc || !width ? <div className="m-auto"><Loading /></div>
        : Array.from({ length: doc.numPages }, (_, i) => <PdfPage key={i} doc={doc} index={i} width={width} ratio={ratio!} />)}
    </div>
  );
}

/** Draws while near the screen and lets go of the memory once far away. */
function PdfPage({ doc, index, width, ratio: guess }: { doc: PDFDocumentProxy; index: number; width: number; ratio: number }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [ratio, setRatio] = useState(guess);
  const [text, setText] = useState("");
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { root: host.current!.closest("[role=region]"), rootMargin: "900px" });
    io.observe(host.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const c = canvas.current!;
    if (!near) { c.width = c.height = 0; return; }
    let live = true;
    let task: { cancel: () => void } | undefined;
    // A short wait, so stepping through sizes doesn't draw each one.
    const t = setTimeout(async () => {
      try {
        const page = await doc.getPage(index + 1);
        if (!live) return;
        const base = page.getViewport({ scale: 1 });
        setRatio(base.height / base.width);
        // Phones refuse very large canvases, so sharpness gives way first.
        const sharp = Math.min(width * Math.min(devicePixelRatio || 1, 2), Math.sqrt(14e6 / (base.height / base.width)));
        const viewport = page.getViewport({ scale: sharp / base.width });
        const next = document.createElement("canvas");
        next.width = Math.floor(viewport.width); next.height = Math.floor(viewport.height);
        const render = page.render({ canvas: next, viewport });
        task = render;
        await render.promise;
        if (!live) return;
        c.width = next.width; c.height = next.height;
        c.getContext("2d")!.drawImage(next, 0, 0);
        next.width = next.height = 0;
        c.dataset.drawn = "1";
        const words = await page.getTextContent();
        if (live) setText(words.items.map((w) => ("str" in w ? w.str + (w.hasEOL ? "\n" : "") : "")).join(""));
      } catch { /* The page went away, or can't be drawn. */ }
    }, 80);
    return () => { live = false; clearTimeout(t); task?.cancel(); };
  }, [near, doc, index, width]);
  return (
    <div ref={host} data-page={index + 1} className="relative shrink-0 bg-white shadow-[0_0_0_1px_var(--line-strong)]" style={{ width, height: width * ratio }}>
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />
      <p className="sr-only">Page {index + 1}. {text}</p>
    </div>
  );
}

const WORD_CSS = ":host{all:initial;display:block}.docx-wrapper{background:none!important;padding:0!important;align-items:stretch!important}.docx-wrapper>section.docx{box-shadow:0 0 0 1px #7d867f!important;margin:0 0 12px!important;background:#fff!important;color:#000;box-sizing:border-box;overflow:hidden}a[href]{text-decoration:underline}";

export function WordView({ file, zoom }: ViewProps) {
  const [ref, space] = useSpace();
  const host = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    // Its own shadow root keeps the document's styles and FluxDrop's apart.
    const root = host.current!.shadowRoot ?? host.current!.attachShadow({ mode: "open" });
    (async () => {
      const [{ openOffice }, docx] = await Promise.all([import("@/lib/preview/office"), import("docx-preview")]);
      await openOffice(file.blob, () => false);
      const styles = document.createElement("div"), body = document.createElement("div");
      await docx.renderAsync(file.blob, body, styles, { useBase64URL: true, ignoreFonts: true, renderAltChunks: false, renderComments: false, renderChanges: false });
      if (!live) return;
      // A document's links can't act on this page, only open websites in a new tab.
      for (const a of body.querySelectorAll("a[href]")) {
        if (/^(https?|mailto):/i.test(a.getAttribute("href")!)) { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); } else a.removeAttribute("href");
      }
      const own = document.createElement("style");
      own.textContent = WORD_CSS;
      root.replaceChildren(styles, own, body);
      setPage(root.querySelector("section")?.offsetWidth || 816);
    })().catch(() => { if (live) setError("This Word document couldn’t be opened. It may be damaged, have a password, or be too large."); });
    return () => { live = false; root.replaceChildren(); };
  }, [file]);
  const fit = page && space ? Math.min((space.w - 24) / page, 1.25) : 1;
  return (
    <div ref={ref} className="flex min-h-full w-max min-w-full flex-col items-center p-3">
      {error ? <div className="m-auto w-full max-w-[100vw]"><Sorry>{error}</Sorry></div> : !page && <div className="m-auto"><Loading /></div>}
      {/* Containment stops anything in the document from being placed outside this box. */}
      <div ref={host} data-testid="preview-word" style={{ zoom: fit * zoom, contain: "layout paint", width: page || undefined, visibility: page ? undefined : "hidden" }} />
    </div>
  );
}

function Grid({ rows, letters, zoom }: { rows: string[][]; letters?: boolean; zoom: number }) {
  const cols = rows.reduce((n, r) => Math.max(n, r.length), 0);
  const head = "sticky bg-raised px-2 text-center font-mono font-normal text-soft";
  if (!cols) return <Middle><p className="text-soft">There’s nothing on this sheet.</p></Middle>;
  return (
    <table className="border-separate border-spacing-0 bg-panel [&_td]:border-r [&_td]:border-b [&_th]:border-r [&_th]:border-b" style={{ fontSize: 14 * zoom }}>
      {letters && <thead><tr><th className={cn(head, "top-0 left-0 z-20")} />{Array.from({ length: cols }, (_, i) => <th key={i} scope="col" className={cn(head, "top-0 z-10 py-1")}>{columnName(i)}</th>)}</tr></thead>}
      <tbody>
        {rows.map((r, y) => (
          <tr key={y}>
            <th scope="row" className={cn(head, "left-0 z-10")}>{y + 1}</th>
            {Array.from({ length: cols }, (_, x) => <td key={x} className={cn("max-w-[24em] min-w-[4em] truncate px-2 py-1", /^-?[\d.,]+%?$/.test(r[x] ?? "") && "text-right tabular-nums")} title={(r[x] ?? "").length > 30 ? r[x] : undefined}>{r[x]}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SheetView({ file, zoom, setNote }: ViewProps) {
  const { value: sheets, error } = useOpened<Sheet[]>(file, async (b) => (await import("@/lib/preview/office")).readWorkbook(b));
  const [at, setAt] = useState("0");
  const sheet = sheets?.[Number(at)];
  useEffect(() => { if (sheet) setNote(sheet.cut ? "showing the first 500 rows and 60 columns" : ""); }, [sheet, setNote]);
  if (error) return <Sorry>{error}</Sorry>;
  if (!sheets) return <Loading />;
  if (!sheet) return <Sorry>This workbook has no sheets to show.</Sorry>;
  return (
    <>
      {sheets.length > 1 && <div className="sticky left-0 w-fit max-w-full p-2"><Segmented label="Sheet" hideLabel value={at} onChange={setAt} options={sheets.map((s, i) => ({ value: String(i), label: s.name }))} /></div>}
      <Grid rows={sheet.rows} letters zoom={zoom} />
    </>
  );
}

export function TableView({ file, zoom, setNote }: ViewProps) {
  const { value, error } = useOpened(file, async (b) => {
    const [read, { default: Papa }] = await Promise.all([readText(b), import("papaparse")]);
    if (!read) return null;
    const { data } = Papa.parse<string[]>(read.text.replace(/^\ufeff/, ""), { preview: 501, skipEmptyLines: true, delimiter: /\.tsv$/i.test(file.name) ? "\t" : "" });
    return { rows: data.slice(0, 500).map((r) => r.slice(0, 60)), cut: data.length > 500 || read.cut || data.some((r) => r.length > 60) };
  });
  useEffect(() => { if (value?.cut) setNote("showing the first 500 rows and 60 columns"); }, [value, setNote]);
  if (error) return <Sorry>{error}</Sorry>;
  if (value === undefined) return <Loading />;
  return value ? <Grid rows={value.rows} zoom={zoom} /> : <Sorry>This doesn’t look like a table.</Sorry>;
}

export function SlidesView({ file, zoom, setNote }: ViewProps) {
  const { value: slides, error } = useOpened(file, async (b) => (await import("@/lib/preview/office")).readSlides(b));
  useEffect(() => { if (slides) setNote("words only, without pictures or layout"); }, [slides, setNote]);
  if (error) return <Sorry>{error}</Sorry>;
  if (!slides) return <Loading />;
  return (
    <ol className="mx-auto flex max-w-[900px] flex-col gap-3 p-3" style={{ fontSize: 17 * zoom }}>
      {slides.map((lines, i) => (
        <li key={i} className="border bg-panel p-[1.4em]">
          <p className="mb-[0.6em] font-mono text-[0.8em] text-soft">Slide {i + 1}</p>
          {lines.length ? lines.map((l, n) => <p key={n} className={n ? "mt-[0.4em]" : "font-display text-[1.4em] leading-tight font-semibold"}>{l}</p>) : <p className="text-soft">No words on this slide</p>}
        </li>
      ))}
    </ol>
  );
}

export function TextView({ file, zoom, setNote }: ViewProps) {
  const { value, error } = useOpened(file, readText);
  useEffect(() => { if (value?.cut) setNote("showing the first 1 MB"); }, [value, setNote]);
  if (error) return <Sorry>{error}</Sorry>;
  if (value === undefined) return <Loading />;
  if (!value) return <Sorry>Browsers can’t show this kind of file. You can still save it and open it in an app.</Sorry>;
  const prose = /\.(txt|md|markdown)$/i.test(file.name) || previewKind(file.name) === "unknown";
  return <pre data-testid="preview-text" className={cn("mx-auto min-h-full bg-panel p-5 break-words whitespace-pre-wrap sm:p-8", prose ? "max-w-[900px] font-sans leading-relaxed" : "font-mono leading-normal")} style={{ fontSize: (prose ? 17 : 14) * zoom }}>{value.text || "This file is empty."}</pre>;
}
