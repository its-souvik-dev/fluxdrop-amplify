"use client";
import { ChevronLeft, ChevronRight, Download, Maximize, Minimize, Minus, Plus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { previewKind } from "@/lib/preview/kind";
import { usePreview, type PreviewFile } from "@/stores/preview";
import { cn } from "@/utils/cn";
import { formatBytes } from "@/utils/format";
import { AudioView, ImageView, NoView, PdfView, SheetView, SlidesView, TableView, TextView, VideoView, WordView, type ViewProps } from "./views";

const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const VIEWS = { image: ImageView, pdf: PdfView, video: VideoView, audio: AudioView, word: WordView, sheet: SheetView, slides: SlidesView, table: TableView, text: TextView, unknown: TextView, none: NoView } satisfies Record<string, (p: ViewProps) => ReactNode>;

export default function Viewer() {
  const { files, index, go, close } = usePreview();
  const file = files[index];
  return (
    <Dialog.Root open={!!file} onOpenChange={(o) => { if (!o) close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
        {file && <Panel file={file} index={index} count={files.length} go={go} />}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Panel({ file, index, count, go }: { file: PreviewFile; index: number; count: number; go: (i: number) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const cameFrom = useRef<HTMLElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [canFull, setCanFull] = useState(false);
  const [note, setNote] = useState("");
  const kind = previewKind(file.name, file.blob.type);
  const zooms = kind !== "none" && kind !== "audio" && kind !== "video";
  const View = VIEWS[kind];

  // iPhones have no full screen for pages. The viewer already fills their screen.
  useEffect(() => {
    setCanFull(!!document.fullscreenEnabled);
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => { document.removeEventListener("fullscreenchange", on); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);
  useEffect(() => { setZoom(1); setNote(""); scroller.current?.scrollTo(0, 0); }, [file]);

  const step = (by: number) => setZoom((z) => STEPS[Math.min(STEPS.length - 1, Math.max(0, STEPS.indexOf(z) + by))]!);
  const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : panel.current!.requestFullscreen()).catch(() => {});
  const onKey = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest("video,audio,[role=radio]")) return;
    if (e.key === "ArrowLeft" && zoom <= 1) go(index - 1);
    else if (e.key === "ArrowRight" && zoom <= 1) go(index + 1);
    else if (zooms && (e.key === "+" || e.key === "=")) step(1);
    else if (zooms && e.key === "-") step(-1);
    else if (zooms && e.key === "0") setZoom(1);
    else if (e.key === "f" && canFull) toggleFull();
    else return;
    e.preventDefault();
  };

  return (
    <Dialog.Content ref={panel} aria-describedby={undefined} data-testid="preview" onKeyDown={onKey}
      onOpenAutoFocus={(e) => { e.preventDefault(); cameFrom.current = document.activeElement as HTMLElement | null; scroller.current?.focus(); }}
      onCloseAutoFocus={(e) => { e.preventDefault(); cameFrom.current?.focus(); }}
      className={cn("fixed inset-0 z-50 flex flex-col overflow-hidden bg-panel text-ink", !full && "sm:inset-4 sm:rounded-[8px] sm:border sm:border-line-strong")}>
      <div className="flex flex-wrap items-center gap-x-1 border-b px-2 py-1.5 sm:flex-nowrap sm:px-3">
        <div className="min-w-0 grow basis-[calc(100%-3.5rem)] px-2 sm:basis-0">
          <Dialog.Title className="truncate font-sans text-base font-medium tracking-normal">{file.name.split("/").pop()}</Dialog.Title>
          <p className="truncate text-sm text-soft" data-testid="preview-note">{[formatBytes(file.blob.size), count > 1 && `file ${index + 1} of ${count}`, note].filter(Boolean).join(", ")}</p>
        </div>
        <Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close preview" className="sm:order-last"><X /></Button></Dialog.Close>
        {count > 1 && (
          <>
            <Button variant="ghost" size="icon" aria-label="Previous file" disabled={index === 0} onClick={() => go(index - 1)}><ChevronLeft /></Button>
            <Button variant="ghost" size="icon" aria-label="Next file" disabled={index === count - 1} onClick={() => go(index + 1)}><ChevronRight /></Button>
          </>
        )}
        {zooms && (
          <>
            <Button variant="ghost" size="icon" aria-label="Smaller" disabled={zoom === STEPS[0]} onClick={() => step(-1)}><Minus /></Button>
            <button type="button" className="min-h-11 w-13 rounded-[6px] text-center font-mono text-sm hover:bg-raised" aria-label={`Size ${zoom * 100}%. Reset`} data-testid="zoom" onClick={() => setZoom(1)}>{zoom * 100}%</button>
            <Button variant="ghost" size="icon" aria-label="Bigger" disabled={zoom === STEPS.at(-1)} onClick={() => step(1)}><Plus /></Button>
          </>
        )}
        {canFull && <Button variant="ghost" className="px-3" aria-label={full ? "Leave full screen" : "Full screen"} onClick={toggleFull}>{full ? <Minimize /> : <Maximize />}<span className="max-md:hidden">{full ? "Leave full screen" : "Full screen"}</span></Button>}
        {file.save && <Button className="ml-auto sm:ml-1" onClick={file.save}><Download />Save</Button>}
      </div>
      <div ref={scroller} tabIndex={0} role="region" aria-label={`Contents of ${file.name}`} className="relative min-h-0 grow overflow-auto overscroll-contain bg-raised focus-visible:outline-offset-[-2px]">
        <View key={index} file={file} zoom={zoom} setZoom={setZoom} setNote={setNote} />
      </div>
    </Dialog.Content>
  );
}
