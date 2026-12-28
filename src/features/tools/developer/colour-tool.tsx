"use client";
import { useMemo, useState } from "react";
import { Input, Notice } from "@/components/ui/controls";
import { contrast, formats, readColour, type Rgb, toHex, toOklch } from "@/lib/dev/color";
import { copyText } from "@/lib/download";
import { plainText, Rows } from "./parts";

/** Names such as "teal" are read by asking the browser to draw one dot. */
function read(text: string): Rgb | null {
  const c = readColour(text);
  if (c || !/^[a-z]+$/i.test(text.trim()) || !CSS.supports("color", text.trim()) || /^(inherit|initial|unset|revert|currentcolor)$/i.test(text.trim())) return c;
  const x = new OffscreenCanvas(1, 1).getContext("2d")!; x.fillStyle = text.trim(); x.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = x.getImageData(0, 0, 1, 1).data; return { r: r!, g: g!, b: b!, a: a! / 255 };
}
const solid = (c: Rgb) => toHex({ ...c, a: 1 });
const Swatch = ({ label, value, onChange }: { label: string; value: Rgb | null; onChange: (v: string) => void }) => <input type="color" aria-label={label} value={value ? solid(value) : "#000000"} onChange={(e) => onChange(e.target.value)} className="h-11 w-14 shrink-0 cursor-pointer rounded-[6px] border border-line-strong bg-panel p-1" />;

export function ColourTool() {
  const [text, setText] = useState("#1d5fd1");
  const [other, setOther] = useState("#ffffff");
  const [copied, setCopied] = useState("");
  const c = useMemo(() => read(text), [text]), bg = useMemo(() => read(other), [other]);
  const ratio = c && bg ? contrast(c, bg) : 0;
  const shades = useMemo(() => { if (!c) return []; const o = toOklch(c); return [0.97, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2].map((l) => toHex(readColour(`oklch(${l} ${(o.c * Math.min(1, (1 - Math.abs(l - 0.6)) * 1.15)).toFixed(4)} ${o.h.toFixed(2)})`)!)); }, [c]);
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section className="min-w-0">
        <div className="flex items-end gap-2"><div className="grow"><Input label="Colour" {...plainText} value={text} onChange={(e) => setText(e.target.value)} className="font-mono" /></div><Swatch label="Pick a colour" value={c} onChange={setText} /></div>
        {c ? <><div className="checker my-5 h-28 border"><div className="size-full" style={{ background: toHex(c) }} /></div><Rows rows={formats(c)} /></> : <div className="mt-4"><Notice tone="error">That isn’t a colour. Try #1d5fd1, rgb(29 95 209), hsl(218 76% 47%) or teal.</Notice></div>}
      </section>
      <section className="min-w-0">
        <div className="flex items-end gap-2"><div className="grow"><Input label="Background to test it on" {...plainText} value={other} onChange={(e) => setOther(e.target.value)} className="font-mono" /></div><Swatch label="Pick a background" value={bg} onChange={setOther} /></div>
        {c && bg && <>
          <div className="my-5 flex h-28 flex-col justify-center border px-6" style={{ background: solid(bg), color: solid(c) }}><span className="text-2xl font-semibold">Can you read this?</span><span>And this, at normal size?</span></div>
          <p className="text-lg" data-testid="contrast"><strong className="font-mono text-2xl font-medium">{(Math.floor(ratio * 100) / 100).toFixed(2)}:1</strong> <span className="ml-2">{ratio >= 7 ? "Clear at any size (AAA)" : ratio >= 4.5 ? "Fine for normal text (AA)" : ratio >= 3 ? "Only for large text and icons" : "Too faint for text"}</span></p>
          <h2 className="mt-8 mb-3 text-lg font-semibold">Lighter and darker</h2>
          <div className="grid grid-cols-3 gap-px sm:grid-cols-9">{shades.map((s, i) => <button key={i} onClick={async () => { if (await copyText(s)) setCopied(s); }} aria-label={`Copy ${s}`} className="h-20 font-mono text-[12px]" style={{ background: s, color: i < 4 ? "#111613" : "#fff" }}>{copied === s ? "Copied" : s}</button>)}</div>
        </>}
      </section>
    </div>
  );
}
