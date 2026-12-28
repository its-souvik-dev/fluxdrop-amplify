"use client";
import { Check, Copy, Download } from "lucide-react";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Segmented } from "@/components/ui/controls";
import { usePageDrop } from "@/hooks/use-file-drop";
import { copyText, saveFile } from "@/lib/download";
import { formatJson } from "@/lib/format-json";
import { plural } from "@/utils/format";

const SAMPLE = `{"name":"FluxDrop","private":true,"tools":["json","diff"],"build":{"id":90071992547409931,"offline":true}}`;
const INDENT = { "2": "  ", "4": "    ", tab: "\t", none: null } as const;
const pane = "h-[min(58vh,560px)] w-full resize-none rounded-[6px] border border-line-strong bg-panel p-4 font-mono text-[14px] leading-relaxed text-ink placeholder:text-soft max-sm:text-base";

export function JsonTool() {
  const [text, setText] = useState(SAMPLE);
  const [indent, setIndent] = useState<keyof typeof INDENT>("2");
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const source = useDeferredValue(text);
  const result = useMemo(() => formatJson(source, INDENT[indent]), [source, indent]);
  usePageDrop(async (files) => { if (files[0]) setText(await files[0].text()); });

  const goToError = () => {
    if (result.ok) return;
    input.current?.focus();
    input.current?.setSelectionRange(result.at, result.at + 1);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Segmented label="Indent" value={indent} onChange={setIndent} options={[{ value: "2", label: "2 spaces" }, { value: "4", label: "4 spaces" }, { value: "tab", label: "Tab" }, { value: "none", label: "Compact" }]} />
        <div className="flex gap-2">
          <Button variant="outline" disabled={!result.ok} onClick={() => result.ok && saveFile(new Blob([result.text], { type: "application/json" }), "formatted.json")}><Download />Save</Button>
          <Button disabled={!result.ok} onClick={async () => { if (result.ok) { setCopied(await copyText(result.text)); setTimeout(() => setCopied(false), 1500); } }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy result"}</Button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <label htmlFor="json-in" className="mb-2 block text-[15px] font-medium">Your JSON</label>
          <textarea id="json-in" ref={input} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Paste JSON or drop a file" className={pane} />
        </div>
        <div>
          <label htmlFor="json-out" className="mb-2 block text-[15px] font-medium">Result</label>
          <textarea id="json-out" readOnly value={result.ok ? result.text : ""} spellCheck={false} wrap="off" className={pane} />
        </div>
      </div>
      <div className="mt-4" aria-live="polite">
        {result.ok ? <p className="text-soft">Valid JSON: {plural(result.values, "value")}, {plural(result.depth, "level")} deep. Numbers are kept exactly as written.</p>
          : text.trim() ? <Notice tone="error"><strong>Line {result.line}, column {result.column}.</strong> {result.message} <button onClick={goToError} className="ml-1 min-h-8 underline underline-offset-4">Show me</button></Notice>
          : <p className="text-soft">Paste some JSON to check it.</p>}
      </div>
    </div>
  );
}
