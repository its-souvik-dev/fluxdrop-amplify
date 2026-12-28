"use client";
import { createTwoFilesPatch, diffChars, diffWordsWithSpace } from "diff";
import { Check, Copy, Download } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Segmented, Switch, TextArea } from "@/components/ui/controls";
import { compare, type Line } from "@/lib/compare";
import { copyText, saveFile } from "@/lib/download";
import { cn } from "@/utils/cn";
import { plural } from "@/utils/format";

const A = "Share files over Wi-Fi.\nFiles up to 1 GB.\nAn account is optional.";
const B = "Share files over Wi-Fi.\nFiles of any size.\nNo account needed.\nWorks offline.";
const SHOWN = 5000;
const CONTEXT = 3;

export function DiffTool() {
  const [a, setA] = useState(A);
  const [b, setB] = useState(B);
  const [by, setBy] = useState<"line" | "word" | "char">("line");
  const [view, setView] = useState<"split" | "one">("split");
  const [space, setSpace] = useState(false);
  const [cases, setCases] = useState(false);
  const [only, setOnly] = useState(false);
  const [copied, setCopied] = useState(false);
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);

  const lines = useMemo(() => (by === "line" ? compare(da, db, space, cases) : null), [by, da, db, space, cases]);
  const parts = useMemo(() => (by === "line" ? null : (by === "word" ? diffWordsWithSpace : diffChars)(da, db, { ignoreCase: cases, timeout: 1500 }) ?? null), [by, da, db, cases]);
  const count = (add: boolean) => by === "line" ? lines?.filter((l) => l.kind === (add ? "add" : "del")).length ?? 0
    : parts?.filter((p) => (add ? p.added : p.removed)).reduce((n, p) => n + (by === "char" ? Array.from(p.value).length : p.value.trim().split(/\s+/).filter(Boolean).length), 0) ?? 0;
  const unit = by === "char" ? "character" : by;
  const patch = () => createTwoFilesPatch("original", "changed", a, b, undefined, undefined, { context: CONTEXT });

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <TextArea label="Original" value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} className="min-h-52 font-mono text-[14px] max-sm:text-base" />
        <TextArea label="Changed" value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} className="min-h-52 font-mono text-[14px] max-sm:text-base" />
      </div>
      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-4">
        <Segmented label="Compare by" value={by} onChange={setBy} options={[{ value: "line", label: "Line" }, { value: "word", label: "Word" }, { value: "char", label: "Character" }]} />
        {by === "line" && <div className="max-sm:hidden"><Segmented label="Show" value={view} onChange={setView} options={[{ value: "split", label: "Side by side" }, { value: "one", label: "Together" }]} /></div>}
        <div className="flex flex-wrap gap-x-6"><Switch label="Ignore capitals" checked={cases} onChange={setCases} />{by === "line" && <><Switch label="Ignore spacing" checked={space} onChange={setSpace} /><Switch label="Only changes" checked={only} onChange={setOnly} /></>}</div>
      </div>
      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-medium" aria-live="polite" data-testid="diff-summary">{!lines && !parts ? "" : count(true) || count(false) ? `${plural(count(true), unit)} added, ${plural(count(false), unit)} removed` : "No differences"}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => { setA(b); setB(a); }}>Swap sides</Button>
          <Button variant="quiet" onClick={() => saveFile(new Blob([patch()], { type: "text/plain" }), "changes.patch")}><Download />Save patch</Button>
          <Button variant="quiet" onClick={async () => { setCopied(await copyText(patch())); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy patch"}</Button>
        </div>
      </div>
      {!lines && !parts ? <Notice tone="error">These texts are too different or too long to compare this way quickly. Try comparing by line, or smaller sections.</Notice>
        : parts ? (
          <div className="border bg-panel p-4 font-mono text-[14px] leading-7 break-words whitespace-pre-wrap">
            {parts.map((p, i) => p.added ? <ins key={i} className="bg-lime text-on-lime no-underline">{p.value}</ins> : p.removed ? <del key={i} className="bg-danger text-bg">{p.value}</del> : p.value)}
          </div>
        ) : <Lines lines={lines!} split={view === "split"} only={only} />}
    </div>
  );
}

const tint = (k?: Line["kind"]) => (k === "add" ? "bg-lime/25" : k === "del" ? "bg-danger/12" : "");

function Text({ l }: { l: Line }) {
  return <>{l.parts.map((p, k) => p.hot ? <mark key={k} className={l.kind === "add" ? "bg-lime text-on-lime" : "bg-danger text-bg"}>{p.text}</mark> : p.text)}{!l.parts.some((p) => p.text) && " "}</>;
}
function Sign({ kind }: { kind?: Line["kind"] }) {
  return <>{kind === "add" ? "+" : kind === "del" ? "−" : ""}<span className="sr-only">{kind === "add" ? "added" : kind === "del" ? "removed" : ""}</span></>;
}

function Lines({ lines, split, only }: { lines: Line[]; split: boolean; only: boolean }) {
  const rows = useMemo(() => {
    const keep = lines.map(() => !only);
    if (only) lines.forEach((l, i) => { if (l.kind !== "same") for (let k = Math.max(0, i - CONTEXT); k <= Math.min(lines.length - 1, i + CONTEXT); k++) keep[k] = true; });
    const out: { left?: Line; right?: Line; one?: Line; gap?: number }[] = [];
    for (let i = 0; i < lines.length;) {
      if (!keep[i]) { const from = i; while (i < lines.length && !keep[i]) i++; out.push({ gap: i - from }); continue; }
      const l = lines[i]!;
      if (!split) { out.push({ one: l }); i++; continue; }
      if (l.kind === "same") { out.push({ left: l, right: l }); i++; continue; }
      const dels: Line[] = [], adds: Line[] = [];
      while (lines[i]?.kind === "del") dels.push(lines[i++]!);
      while (lines[i]?.kind === "add") adds.push(lines[i++]!);
      for (let k = 0; k < Math.max(dels.length, adds.length); k++) out.push({ left: dels[k], right: adds[k] });
    }
    return out;
  }, [lines, split, only]);
  const num = "w-10 px-2 text-right align-top text-soft select-none";
  const half = (l: Line | undefined, n: number | undefined, edge: string) => (
    <><td className={cn(num, tint(l?.kind), edge)}>{n}</td><td className={cn("w-5 text-center align-top select-none", tint(l?.kind))}><Sign kind={l?.kind} /></td><td className={cn("w-1/2 pr-3 break-words whitespace-pre-wrap", l ? tint(l.kind) : "bg-raised")}>{l && <Text l={l} />}</td></>
  );
  return (
    <>
      <div className="overflow-x-auto border bg-panel font-mono text-[14px] leading-7">
        <table className={cn("w-full border-collapse", split && "table-auto [overflow-wrap:anywhere]")}>
          <caption className="sr-only">Line by line comparison</caption>
          <tbody>
            {rows.slice(0, SHOWN).map((r, i) => r.gap ? <tr key={i}><td colSpan={6} className="bg-raised px-3 text-soft">{plural(r.gap, "unchanged line")}</td></tr>
              : r.one ? (
                <tr key={i} className={tint(r.one.kind)}>
                  <td className={num}>{r.one.a}</td><td className={num}>{r.one.b}</td><td className="w-6 text-center align-top select-none"><Sign kind={r.one.kind} /></td><td className="pr-4 whitespace-pre"><Text l={r.one} /></td>
                </tr>
              ) : <tr key={i}>{half(r.left, r.left?.a, "")}{half(r.right, r.right?.b, "border-l")}</tr>)}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN && <p className="mt-3 text-soft">Showing the first {SHOWN.toLocaleString("en")} lines.</p>}
    </>
  );
}
