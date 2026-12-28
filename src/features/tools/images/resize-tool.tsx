"use client";
import { useEffect, useRef, useState } from "react";
import { Input, Notice, Segmented } from "@/components/ui/controls";
import { useJobWorker } from "@/hooks/use-job-worker";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { Crop, ImageJob, ImageResult } from "@/types/image";
import { splitName } from "@/utils/format";
import { imageWorker } from "@/workers/create";
import { FilePicker } from "../shared/file-picker";
import { ResultActions } from "../shared/result-actions";
import { Workbench } from "../shared/tool-page";
import { useToolFiles } from "../shared/use-tool-files";
import { EXT, FileChip } from "./encode-tool";

const RATIOS = [{ value: "free", label: "Free" }, { value: "1", label: "1:1" }, { value: "0.8", label: "4:5" }, { value: "1.5", label: "3:2" }, { value: "1.7777777778", label: "16:9" }];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function fitCrop(ratio: number, W: number, H: number): Crop {
  const w = Math.min(W, H * ratio);
  const h = w / ratio;
  return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w: Math.round(w), h: Math.round(h) };
}

export function ResizeTool() {
  const tool = useToolFiles(["image"]);
  const worker = useJobWorker<ImageJob, ImageResult>(imageWorker);
  const [picked, setPicked] = useState<string>();
  const f = tool.files.find((x) => x.id === picked) ?? tool.files[0];
  const url = useObjectUrl(f?.file);
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const [broken, setBroken] = useState(false);
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, w: 1, h: 1 });
  const [ratio, setRatio] = useState("free");
  /** Output width the person typed; empty follows the crop. */
  const [outW, setOutW] = useState("");
  const [outH, setOutH] = useState("");

  useEffect(() => { setSize(null); setBroken(false); setRatio("free"); setOutW(""); setOutH(""); }, [f?.id]);
  if (!f) return <FilePicker tool={tool} accept="image/*" what="an image" />;

  const width = outW ? Number(outW) : outH ? Math.round((Number(outH) * crop.w) / crop.h) : crop.w;
  const height = outH && !outW ? Number(outH) : Math.round((width * crop.h) / crop.w);
  const bad = !(width >= 1 && height >= 1 && width <= 16000 && height <= 16000);

  const setPart = (k: keyof Crop) => (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!size) return;
    const v = Math.round(Number(e.target.value)) || 0;
    setRatio("free");
    setCrop((c) => {
      const n = { ...c, [k]: v };
      n.x = clamp(n.x, 0, size.W - 1); n.y = clamp(n.y, 0, size.H - 1);
      n.w = clamp(n.w, 1, size.W - n.x); n.h = clamp(n.h, 1, size.H - n.y);
      return n;
    });
  };

  const prepare = async () => {
    const r = await worker.run({ file: f.file, format: /png/.test(f.file.type) ? "png" : "auto", quality: 90, crop, width, height });
    return [{ blob: r.blob, name: `${splitName(f.file.name)[0]}-${r.width}x${r.height}.${EXT[r.format]}` }];
  };

  return (
    <Workbench
      controls={
        <>
          <Segmented label="Crop shape" value={ratio} onChange={(r) => { setRatio(r); if (size && r !== "free") setCrop(fitCrop(Number(r), size.W, size.H)); }} options={RATIOS} />
          <fieldset>
            <legend className="mb-2 text-[15px] font-medium">Crop area, in pixels</legend>
            <div className="grid grid-cols-4 gap-2">
              {(["x", "y", "w", "h"] as const).map((k) => (
                <label key={k} className="text-sm text-soft">
                  {{ x: "Left", y: "Top", w: "Width", h: "Height" }[k]}
                  <input type="number" inputMode="numeric" value={crop[k]} onChange={setPart(k)} className="mt-1 h-11 w-full rounded-[6px] border border-line-strong bg-panel px-2 font-mono text-base text-ink" />
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Final width" type="number" inputMode="numeric" min={1} placeholder={String(width)} value={outW} onChange={(e) => { setOutW(e.target.value); setOutH(""); }} />
            <Input label="Final height" type="number" inputMode="numeric" min={1} placeholder={String(height)} value={outH} onChange={(e) => { setOutH(e.target.value); setOutW(""); }} />
          </div>
          <p className="-mt-3 text-sm text-soft">
            {bad ? "Choose a size between 1 and 16,000 pixels." : <>Saves at <span className="font-mono text-ink" data-testid="out-size">{width} × {height}</span>. {width > crop.w ? "Larger than the crop, so it may look soft." : "Proportions are kept."}</>}
          </p>
          <ResultActions label="Save image" prepare={prepare} disabled={!size || bad} />
        </>
      }
    >
      {broken ? <Notice tone="error">This browser can’t open that image.</Notice> : (
        <div className="checker grid min-h-72 place-items-center overflow-hidden border p-3">
          {url && (
            <div className="relative select-none">
              <img src={url} alt={f.file.name} draggable={false} className="block max-h-[62vh] max-w-full" onError={() => setBroken(true)}
                onLoad={(e) => { const i = e.currentTarget; const s = { W: i.naturalWidth, H: i.naturalHeight }; setSize(s); setCrop({ x: 0, y: 0, w: s.W, h: s.H }); }} />
              {size && <CropBox size={size} crop={crop} setCrop={setCrop} ratio={ratio === "free" ? null : Number(ratio)} />}
            </div>
          )}
        </div>
      )}
      <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-2">
        {tool.files.map((x) => <FileChip key={x.id} f={x} on={x.id === f.id} pick={() => setPicked(x.id)} remove={() => tool.remove(x.id)} />)}
        <div className="shrink-0"><FilePicker tool={tool} accept="image/*" what="images" compact /></div>
      </div>
    </Workbench>
  );
}

function CropBox({ size: { W, H }, crop, setCrop, ratio }: { size: { W: number; H: number }; crop: Crop; setCrop: (c: Crop) => void; ratio: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = (cx: -1 | 0 | 1, cy: -1 | 0 | 1) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const rect = box.current!.getBoundingClientRect();
    const k = W / rect.width;
    const start = { x: e.clientX, y: e.clientY, c: crop };
    const move = (m: PointerEvent) => {
      const dx = (m.clientX - start.x) * k;
      const dy = (m.clientY - start.y) * k;
      const c = start.c;
      if (!cx && !cy) return setCrop({ ...c, x: Math.round(clamp(c.x + dx, 0, W - c.w)), y: Math.round(clamp(c.y + dy, 0, H - c.h)) });
      // The corner opposite the one being dragged stays put.
      const ax = cx > 0 ? c.x : c.x + c.w;
      const ay = cy > 0 ? c.y : c.y + c.h;
      const maxW = cx > 0 ? W - ax : ax;
      const maxH = cy > 0 ? H - ay : ay;
      let w = clamp(c.w + dx * cx, 8, maxW);
      let h = clamp(c.h + dy * cy, 8, maxH);
      if (ratio) { w = Math.min(Math.max(w, h * ratio), maxW, maxH * ratio); h = w / ratio; }
      setCrop({ x: Math.round(cx > 0 ? ax : ax - w), y: Math.round(cy > 0 ? ay : ay - h), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) });
    };
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  };
  const pct = { left: `${(crop.x / W) * 100}%`, top: `${(crop.y / H) * 100}%`, width: `${(crop.w / W) * 100}%`, height: `${(crop.h / H) * 100}%` };
  return (
    <div ref={box} className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute cursor-move touch-none border-2 border-white shadow-[0_0_0_9999px_rgb(17_22_19/0.62)]" style={pct} onPointerDown={drag(0, 0)}>
        {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([x, y]) => (
          <span key={`${x}${y}`} onPointerDown={drag(x, y)} className="absolute grid size-11 touch-none place-items-center"
            style={{ [x < 0 ? "left" : "right"]: -6, [y < 0 ? "top" : "bottom"]: -6, cursor: x === y ? "nwse-resize" : "nesw-resize" }}>
            <i className="block size-4 border-2 border-[#111613] bg-white" />
          </span>
        ))}
      </div>
    </div>
  );
}
