"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Segmented } from "@/components/ui/controls";
import { usePageDrop } from "@/hooks/use-file-drop";
import { errorText, isAbort, JobWorker } from "@/lib/job-worker";
import { formatWorker } from "@/workers/create";
import type { CodeKind, FormatJob } from "@/workers/format.worker";
import { CodeBox, CopyButton, Pick, SaveButton } from "./parts";

const KINDS = [["js", "JavaScript and JSX"], ["ts", "TypeScript"], ["html", "HTML"], ["css", "CSS and SCSS"], ["sql", "SQL"], ["markdown", "Markdown"], ["yaml", "YAML"]] as const;
const EXT: Record<string, CodeKind> = { js: "js", jsx: "js", mjs: "js", ts: "ts", tsx: "ts", html: "html", htm: "html", css: "css", scss: "css", sql: "sql", md: "markdown", yml: "yaml", yaml: "yaml" };
const SAMPLE = `const total=items.filter(i=>i.ok).map(({price,qty})=>price*qty).reduce((a,b)=>a+b,0)\nif(total>100){send({total,note:'Large order'})}`;

export function CodeTool() {
  const [text, setText] = useState(SAMPLE);
  const [kind, setKind] = useState<CodeKind>("js");
  const [indent, setIndent] = useState<"2" | "4" | "tab">("2");
  const [out, setOut] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const worker = useRef<JobWorker<FormatJob, string> | null>(null);
  useEffect(() => () => { worker.current?.dispose(); worker.current = null; }, []);
  useEffect(() => { setOut(""); setError(""); }, [kind, text, indent]);
  usePageDrop(async ([f]) => { if (!f) return; const k = EXT[f.name.split(".").pop()!.toLowerCase()]; if (k) setKind(k); setText(await f.text()); });
  const run = async () => {
    setBusy(true); setError("");
    try { setOut(await (worker.current ??= new JobWorker(formatWorker)).run({ kind, text, width: indent === "4" ? 4 : 2, tabs: indent === "tab" })); } catch (e) { if (!isAbort(e)) { setOut(""); setError(errorText(e)); } } finally { setBusy(false); }
  };
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div className="w-full sm:w-64"><Pick label="Language" value={kind} onChange={setKind} options={KINDS} /></div>
        <Segmented label="Indent" value={indent} onChange={setIndent} options={[{ value: "2", label: "2 spaces" }, { value: "4", label: "4 spaces" }, { value: "tab", label: "Tab" }]} />
        <Button size="lg" disabled={busy || !text.trim()} onClick={() => void run()}>{busy ? "Tidying…" : "Tidy code"}</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CodeBox label="Your code" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste code or drop a file" />
        <CodeBox label="Tidied" readOnly value={out} wrap="off" data-testid="tidied" />
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[560px]" aria-live="polite">{error && <Notice tone="error">{error}</Notice>}</div>
        <div className="flex gap-2"><SaveButton text={out} name={`tidied.${kind === "markdown" ? "md" : kind}`} /><CopyButton text={out} label="Copy result" /></div>
      </div>
    </div>
  );
}
