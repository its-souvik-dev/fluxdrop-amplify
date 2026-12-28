"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { Notice } from "@/components/ui/controls";
import { usePageDrop } from "@/hooks/use-file-drop";
import { type DataKind, losesDigits, type OutKind, readData, writeData } from "@/lib/dev/convert";
import { CodeBox, CopyButton, Pick, SaveButton } from "./parts";

const NAMES = { json: "JSON", yaml: "YAML", csv: "CSV", ts: "TypeScript types" } as const;
const SAMPLE = `[\n  { "name": "Asha", "city": "Kolkata", "orders": 3 },\n  { "name": "Ravi", "city": "Pune", "orders": 7, "vip": true }\n]`;

export function ConvertTool() {
  const [text, setText] = useState(SAMPLE);
  const [from, setFrom] = useState<DataKind>("json");
  const [to, setTo] = useState<OutKind>("yaml");
  const source = useDeferredValue(text);
  const r = useMemo((): { out: string; error?: string } => { if (!source.trim()) return { out: "" }; try { return { out: writeData(readData(source, from), to) }; } catch (e) { return { out: "", error: (e as Error).message }; } }, [source, from, to]);
  usePageDrop(async ([f]) => { if (!f) return; const ext = f.name.split(".").pop()!.toLowerCase(); if (ext === "json" || ext === "csv") setFrom(ext); else if (/^ya?ml$/.test(ext)) setFrom("yaml"); setText(await f.text()); });
  return (
    <div>
      <div className="mb-5 grid max-w-[520px] grid-cols-2 gap-4">
        <Pick label="From" value={from} onChange={setFrom} options={[["json", "JSON"], ["yaml", "YAML"], ["csv", "CSV"]]} />
        <Pick label="To" value={to} onChange={setTo} options={[["json", "JSON"], ["yaml", "YAML"], ["csv", "CSV"], ["ts", "TypeScript types"]]} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CodeBox label={`Your ${NAMES[from]}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste here or drop a file" />
        <CodeBox label={NAMES[to]} readOnly value={r.out} wrap="off" data-testid="converted" />
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[560px]" aria-live="polite">
          {r.error && <Notice tone="error">{r.error}</Notice>}
          {r.out && losesDigits(source) && <Notice>Some numbers here are too long for JavaScript, so their last digits were rounded. Put them in quotes to keep them exact.</Notice>}
        </div>
        <div className="flex gap-2"><SaveButton text={r.out} name={`converted.${to}`} /><CopyButton text={r.out} label="Copy result" /></div>
      </div>
    </div>
  );
}
