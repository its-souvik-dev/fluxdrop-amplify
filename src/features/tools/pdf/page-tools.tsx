"use client";
import { ArrowLeft, ArrowRight, Check, RotateCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice, Progress, Segmented } from "@/components/ui/controls";
import { useJobWorker } from "@/hooks/use-job-worker";
import type { PdfJob } from "@/types/pdf";
import { cn } from "@/utils/cn";
import { plural, splitName } from "@/utils/format";
import { formatRanges, parseRanges } from "@/utils/ranges";
import { pdfWorker } from "@/workers/create";
import { FilePicker } from "../shared/file-picker";
import { ResultActions } from "../shared/result-actions";
import { Workbench } from "../shared/tool-page";
import { useToolFiles } from "../shared/use-tool-files";
import { PageThumb, usePdf } from "./page-thumb";

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3";

export function SplitPdfTool() {
  const tool = useToolFiles(["pdf"]);
  const f = tool.files[0];
  const { doc, error } = usePdf(f?.file);
  const worker = useJobWorker<PdfJob, Blob[]>(pdfWorker);
  const [mode, setMode] = useState<"pick" | "every">("pick");
  const [text, setText] = useState("");
  const [every, setEvery] = useState("1");
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => setText(""), [f?.id]);
  if (!f) return <FilePicker tool={tool} accept="application/pdf,.pdf" what="a PDF" multiple={false} />;
  if (error) return <Problem text={error} reset={() => tool.remove(f.id)} />;
  if (!doc) return <p className="py-10 text-soft">Opening {f.file.name}…</p>;

  const count = doc.numPages;
  const { pages, error: rangeError } = parseRanges(text, count);
  const n = Math.floor(Number(every));
  const groups = mode === "pick" ? (pages.length ? [pages] : []) : n >= 1 ? Array.from({ length: Math.ceil(count / n) }, (_, i) => Array.from({ length: Math.min(n, count - i * n) }, (_, j) => i * n + j)) : [];
  const stem = splitName(f.file.name)[0];
  const toggle = (i: number) => setText(formatRanges(pages.includes(i) ? pages.filter((p) => p !== i) : [...pages, i]));

  return (
    <Workbench
      controls={
        <>
          <Segmented label="How to split" value={mode} onChange={setMode} options={[{ value: "pick", label: "Choose pages" }, { value: "every", label: "Every few pages" }]} />
          {mode === "pick" ? (
            <Input label="Pages to keep" value={text} onChange={(e) => setText(e.target.value)} placeholder="1-3, 8" hint={rangeError ?? (pages.length ? `${plural(pages.length, "page")} in one new PDF.` : "Type page numbers or select them.")} aria-invalid={!!rangeError} />
          ) : (
            <Input label="Pages in each PDF" type="number" min={1} max={count} value={every} onChange={(e) => setEvery(e.target.value)} hint={groups.length ? `Makes ${plural(groups.length, "PDF")}.` : "Enter 1 or more."} />
          )}
          {progress !== null && <Progress value={progress} label="Splitting" />}
          <ResultActions label={groups.length > 1 ? `Save ${groups.length} PDFs as ZIP` : "Save PDF"} disabled={!groups.length} zipName={`${stem}-split.zip`} prepare={async () => {
            setProgress(0);
            try {
              const blobs = await worker.run({ op: "extract", file: f.file, groups }, setProgress);
              return blobs.map((blob, i) => ({ blob, name: `${stem}-pages-${formatRanges(groups[i]!).replace(/, /g, "_").slice(0, 60)}.pdf` }));
            } finally { setProgress(null); }
          }} />
          <Button variant="ghost" onClick={() => tool.remove(f.id)}>Choose another PDF</Button>
        </>
      }
    >
      <h2 className="mb-3 truncate text-lg font-medium">{f.file.name}, {plural(count, "page")}</h2>
      <div className={GRID}>
        {Array.from({ length: count }, (_, i) => {
          const on = mode === "pick" && pages.includes(i);
          return (
            <button key={i} disabled={mode === "every"} aria-pressed={on} aria-label={`Page ${i + 1}`} onClick={() => toggle(i)}
              className={cn("relative rounded-[6px] border bg-panel pb-2 disabled:cursor-default", on ? "border-ink ring-1 ring-ink" : "border-line hover:not-disabled:border-line-strong")}>
              <PageThumb doc={doc} index={i} />
              <span className="font-mono text-sm">{i + 1}</span>
              {on && <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-[4px] bg-lime text-on-lime"><Check className="size-4" /></span>}
            </button>
          );
        })}
      </div>
    </Workbench>
  );
}

type PageState = { key: number; index: number; turn: number };

export function OrganizePdfTool() {
  const tool = useToolFiles(["pdf"]);
  const f = tool.files[0];
  const { doc, error } = usePdf(f?.file);
  const worker = useJobWorker<PdfJob, Blob[]>(pdfWorker);
  const [pages, setPages] = useState<PageState[]>([]);
  const [undo, setUndo] = useState<PageState[][]>([]);
  const [dragging, setDragging] = useState<number | null>(null);
  useEffect(() => { setPages(doc ? Array.from({ length: doc.numPages }, (_, i) => ({ key: i, index: i, turn: 0 })) : []); setUndo([]); }, [doc]);
  if (!f) return <FilePicker tool={tool} accept="application/pdf,.pdf" what="a PDF" multiple={false} />;
  if (error) return <Problem text={error} reset={() => tool.remove(f.id)} />;
  if (!doc) return <p className="py-10 text-soft">Opening {f.file.name}…</p>;

  const change = (next: PageState[]) => { setUndo((u) => [...u.slice(-49), pages]); setPages(next); };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    const next = [...pages];
    next.splice(to, 0, next.splice(from, 1)[0]!);
    change(next);
  };
  const turnAll = () => change(pages.map((p) => ({ ...p, turn: p.turn + 90 })));

  return (
    <Workbench
      controls={
        <>
          <p className="text-lg">{pages.length ? `${plural(pages.length, "page")} of ${doc.numPages} kept.` : "Every page is deleted. Undo to bring one back."}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="quiet" onClick={turnAll} disabled={!pages.length}><RotateCw />Turn all</Button>
            <Button variant="quiet" disabled={!undo.length} onClick={() => { setPages(undo.at(-1)!); setUndo((u) => u.slice(0, -1)); }}>Undo</Button>
          </div>
          <ResultActions label="Save PDF" disabled={!pages.length} prepare={async () => {
            const [blob] = await worker.run({ op: "organize", file: f.file, pages: pages.map(({ index, turn }) => ({ index, turn })) });
            return [{ blob: blob!, name: `${splitName(f.file.name)[0]}-edited.pdf` }];
          }} />
          <Button variant="ghost" onClick={() => tool.remove(f.id)}>Choose another PDF</Button>
        </>
      }
    >
      <h2 className="mb-3 truncate text-lg font-medium">{f.file.name}</h2>
      <ol className={GRID}>
        {pages.map((p, i) => (
          <li key={p.key} draggable onDragStart={(e) => { setDragging(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }} onDragEnd={() => setDragging(null)}
            onDragOver={(e) => { if (dragging !== null) e.preventDefault(); }} onDrop={(e) => { if (dragging !== null) { e.preventDefault(); move(dragging, i); setDragging(null); } }}
            className={cn("cursor-grab rounded-[6px] border bg-panel", dragging === i && "opacity-40")} data-page={p.index + 1}>
            <PageThumb doc={doc} index={p.index} turn={p.turn} />
            <p className="text-center font-mono text-sm">{p.index + 1}</p>
            <div className="flex justify-between">
              {([["Move earlier", ArrowLeft, () => move(i, i - 1), i === 0], ["Move later", ArrowRight, () => move(i, i + 1), i === pages.length - 1],
                ["Turn", RotateCw, () => change(pages.map((x) => (x.key === p.key ? { ...x, turn: x.turn + 90 } : x))), false],
                ["Delete", Trash2, () => change(pages.filter((x) => x.key !== p.key)), false]] as const).map(([name, Icon, act, off]) => (
                <button key={name} onClick={act} disabled={off} aria-label={`${name} page ${p.index + 1}`} title={name} className="grid h-11 grow place-items-center hover:not-disabled:bg-raised disabled:opacity-30"><Icon className="size-4" /></button>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </Workbench>
  );
}

function Problem({ text, reset }: { text: string; reset: () => void }) {
  return <div className="flex flex-col items-start gap-4"><Notice tone="error">{text}</Notice><Button variant="quiet" onClick={reset}>Choose another PDF</Button></div>;
}
