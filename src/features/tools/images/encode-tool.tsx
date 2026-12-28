"use client";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Progress, Segmented, Slider } from "@/components/ui/controls";
import { useJobWorker } from "@/hooks/use-job-worker";
import { useObjectUrl } from "@/hooks/use-object-url";
import { errorText, isAbort } from "@/lib/job-worker";
import type { TrayFile } from "@/stores/tray";
import type { ImageFormat, ImageJob, ImageResult } from "@/types/image";
import { cn } from "@/utils/cn";
import { formatBytes, plural, splitName } from "@/utils/format";
import { imageWorker } from "@/workers/create";
import { FilePicker } from "../shared/file-picker";
import { ResultActions, type Output } from "../shared/result-actions";
import { Workbench } from "../shared/tool-page";
import { useToolFiles } from "../shared/use-tool-files";

const SIDES = [{ value: "0", label: "Original" }, { value: "3840", label: "3840" }, { value: "1920", label: "1920" }, { value: "1080", label: "1080" }];
export const EXT: Record<ImageFormat, string> = { jpeg: "jpg", png: "png", webp: "webp", avif: "avif" };

export function EncodeTool({ mode }: { mode: "compress" | "convert" }) {
  const tool = useToolFiles(["image"]);
  const worker = useJobWorker<ImageJob, ImageResult>(imageWorker);
  const [format, setFormat] = useState<ImageFormat | "auto">(mode === "compress" ? "auto" : "jpeg");
  const [quality, setQuality] = useState(mode === "compress" ? 72 : 85);
  const [side, setSide] = useState("0");
  const [picked, setPicked] = useState<string>();
  const [results, setResults] = useState<Record<string, ImageResult>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [batch, setBatch] = useState<number | null>(null);

  const settings = `${format}|${quality}|${side}`;
  const selected = tool.files.find((f) => f.id === picked) ?? tool.files[0];
  const keyOf = (f: TrayFile) => `${f.id}|${settings}`;
  const current = selected && results[keyOf(selected)];
  const cache = useRef(results);
  cache.current = results;

  const run = async (f: TrayFile) => {
    const key = keyOf(f);
    if (cache.current[key]) return cache.current[key];
    const res = await worker.run({ file: f.file, format, quality, maxSide: Number(side) || undefined, keepSmaller: mode === "compress" });
    setResults((r) => ({ ...r, [key]: res }));
    return res;
  };

  // Results for old settings are dropped so a long session doesn't hoard memory.
  useEffect(() => {
    setResults((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k.endsWith(`|${settings}`))));
    setErrors({});
  }, [settings]);

  useEffect(() => {
    if (!selected || current) return;
    const t = setTimeout(() => {
      run(selected).catch((e) => { if (!isAbort(e)) setErrors((x) => ({ ...x, [selected.id]: errorText(e) })); });
    }, 220);
    return () => { clearTimeout(t); worker.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, settings]);

  const prepare = async (): Promise<Output[]> => {
    const out: Output[] = [];
    const failed: string[] = [];
    setBatch(0);
    try {
      for (const [i, f] of tool.files.entries()) {
        try {
          const r = await run(f);
          out.push({ blob: r.blob, name: `${splitName(f.file.name)[0]}.${EXT[r.format]}` });
        } catch (e) {
          if (isAbort(e)) throw e;
          failed.push(f.file.name);
          setErrors((x) => ({ ...x, [f.id]: errorText(e) }));
        }
        setBatch((i + 1) / tool.files.length);
      }
    } finally { setBatch(null); }
    if (!out.length) throw new Error(`None of these images could be ${mode === "compress" ? "compressed" : "converted"}.`);
    return out;
  };

  if (!selected) return <FilePicker tool={tool} accept="image/*" what="images" />;
  const error = errors[selected.id];
  const saved = current ? 1 - current.blob.size / selected.file.size : 0;
  const verb = mode === "compress" ? "compressed" : "converted";

  return (
    <Workbench
      controls={
        <>
          {mode === "compress" ? (
            <Segmented label="Format" value={format} onChange={setFormat} options={[{ value: "auto", label: "Same" }, { value: "jpeg", label: "JPEG" }, { value: "webp", label: "WebP" }, { value: "avif", label: "AVIF" }]} />
          ) : (
            <Segmented label="Convert to" value={format} onChange={setFormat} options={[{ value: "jpeg", label: "JPEG" }, { value: "png", label: "PNG" }, { value: "webp", label: "WebP" }, { value: "avif", label: "AVIF" }]} />
          )}
          {format !== "png" && <Slider label="Quality" value={quality} onChange={setQuality} min={20} max={100} step={1} />}
          <Segmented label="Longest side, in pixels" value={side} onChange={setSide} options={SIDES} />
          <dl className="border-y py-4" aria-live="polite">
            <div className="flex items-baseline justify-between">
              <dt className="text-soft">Before</dt><dd className="font-mono">{formatBytes(selected.file.size)}</dd>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <dt className="text-soft">After</dt>
              <dd className="font-display text-[34px] leading-none font-semibold tracking-tight" data-testid="after-size">{current ? formatBytes(current.blob.size) : error ? "None" : "…"}</dd>
            </div>
            {current && (
              <p className="mt-3 text-[15px] text-soft">
                {current.keptOriginal ? "Already well compressed, so only its metadata was removed." : saved > 0.005 ? `${Math.round(saved * 100)}% smaller.` : `${Math.round(-saved * 100)}% larger than the original.`} {current.width} × {current.height}
              </p>
            )}
          </dl>
          {batch !== null && <Progress value={batch} label="Processing images" />}
          <ResultActions label={tool.files.length > 1 ? `Save all ${tool.files.length} as ZIP` : "Save image"} prepare={prepare} zipName={`${verb}-images.zip`} />
          <p className="text-sm text-soft">Saved copies don’t include location or camera details.</p>
        </>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : <Compare key={selected.id} before={selected.file} after={current?.blob} />}
      <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-2">
        {tool.files.map((f) => (
          <FileChip key={f.id} f={f} on={f.id === selected.id} bad={!!errors[f.id]} pick={() => setPicked(f.id)} remove={() => tool.remove(f.id)} />
        ))}
        <div className="shrink-0"><FilePicker tool={tool} accept="image/*" what="images" compact /></div>
      </div>
      {tool.files.length > 1 && <p className="mt-2 text-sm text-soft">These settings apply to {plural(tool.files.length, "image")}.</p>}
      {/gif/.test(selected.file.type) && <div className="mt-3"><Notice>Only the first frame of an animated GIF is kept.</Notice></div>}
    </Workbench>
  );
}

export function FileChip({ f, on, bad, pick, remove }: { f: TrayFile; on: boolean; bad?: boolean; pick: () => void; remove: () => void }) {
  const url = useObjectUrl(f.file);
  return (
    <div className={cn("flex shrink-0 items-center rounded-[6px] border bg-panel", on ? "border-ink" : "border-line", bad && "border-danger")}>
      <button onClick={pick} aria-pressed={on} className="flex items-center gap-2 p-1.5 text-left">
        <img src={url} alt="" className="size-10 rounded-[3px] bg-raised object-cover" />
        <span className="max-w-32 truncate text-sm">{f.file.name}</span>
      </button>
      <Button variant="ghost" size="icon" aria-label={`Remove ${f.file.name}`} onClick={remove}><X /></Button>
    </div>
  );
}

function Compare({ before, after }: { before: Blob; after?: Blob }) {
  const [at, setAt] = useState(50);
  const a = useObjectUrl(before);
  const b = useObjectUrl(after);
  return (
    <div className="checker relative grid h-[min(62vh,600px)] min-h-72 place-items-center overflow-hidden border">
      {a && <img src={a} alt="Original" className="absolute inset-0 size-full object-contain" style={b ? { clipPath: `inset(0 ${100 - at}% 0 0)` } : undefined} />}
      {b && <img src={b} alt="Result" className="absolute inset-0 size-full object-contain" style={{ clipPath: `inset(0 0 0 ${at}%)` }} data-testid="result-image" />}
      {b && (
        <>
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_#111613]" style={{ left: `${at}%` }}>
            <span className="absolute top-1/2 left-1/2 h-11 w-6 -translate-1/2 rounded-[5px] border-2 border-[#111613] bg-white" />
          </div>
          <input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Compare original and result" className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
        </>
      )}
      <span className="pointer-events-none absolute top-3 left-3 bg-[#111613] px-2 py-1 text-sm text-white">Original</span>
      <span className="pointer-events-none absolute top-3 right-3 bg-[#111613] px-2 py-1 text-sm text-white">{b ? "Result" : "Working…"}</span>
    </div>
  );
}
