"use client";
import { useEffect, useRef, useState } from "react";
import { Input, Notice, Switch } from "@/components/ui/controls";
import { MAX_HITS, type RegexJob, type RegexResult } from "@/lib/dev/regex";
import { errorText, isAbort, JobWorker } from "@/lib/job-worker";
import { plural } from "@/utils/format";
import { regexWorker } from "@/workers/create";
import { CodeBox, CopyButton, plainText } from "./parts";

const FLAGS = [["g", "Find all"], ["i", "Ignore case"], ["m", "^ and $ match each line"], ["s", ". matches new lines"], ["u", "Full Unicode"]] as const;
const LIMIT = 2000;

export function RegexTool() {
  const [source, setSource] = useState("(?<name>[\\w.]+)@([\\w.]+\\w)");
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState("Write to asha@example.com or ravi.k@test.org.");
  const [swapping, setSwapping] = useState(false);
  const [swap, setSwap] = useState("$<name> at $2");
  const [result, setResult] = useState<{ r: RegexResult; text: string } | null>(null);
  const [error, setError] = useState("");
  const worker = useRef<JobWorker<RegexJob, RegexResult> | null>(null);

  useEffect(() => {
    let live = true, slow: ReturnType<typeof setTimeout>;
    const wait = setTimeout(async () => {
      if (!source) { setResult(null); setError(""); return; }
      const w = (worker.current ??= new JobWorker(regexWorker));
      // Some patterns take years on ordinary text. Running apart from the page means they can be stopped.
      slow = setTimeout(() => { w.dispose(); if (live) { setResult(null); setError("This pattern takes too long on this text, so it was stopped. Look for repeats inside repeats, such as (a+)+."); } }, LIMIT);
      try { const r = await w.run({ source, flags, text, swap: swapping ? swap : null }); if (live) { setResult({ r, text }); setError(""); } }
      catch (e) { if (live && !isAbort(e)) { setResult(null); setError(errorText(e).replace(/^Invalid regular expression: (\/.*\/\w*: )?/, "")); } }
      finally { clearTimeout(slow); }
    }, 120);
    return () => { live = false; clearTimeout(wait); };
  }, [source, flags, text, swap, swapping]);
  useEffect(() => () => { worker.current?.dispose(); worker.current = null; }, []);

  const hits = result?.r.hits ?? [];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
      <div className="grid min-w-0 gap-5">
        <Input label="Pattern" {...plainText} value={source} onChange={(e) => setSource(e.target.value)} className="font-mono" hint="JavaScript style, without the slashes" />
        <CodeBox label="Text to search" value={text} onChange={(e) => setText(e.target.value)} className="h-40" />
        <div aria-live="polite">{error ? <Notice tone="error">{error}</Notice> : <p className="text-lg font-medium" data-testid="count">{hits.length ? `${plural(hits.length, "match", "matches")}${result!.r.more ? `. Showing the first ${MAX_HITS.toLocaleString("en")}` : ""}` : source ? "No matches" : "Type a pattern"}</p>}</div>
        {hits.length > 0 && <p className="max-h-72 overflow-auto border bg-panel p-4 font-mono text-[14px] leading-relaxed break-words whitespace-pre-wrap" data-testid="marked">{mark(result!.text, hits)}</p>}
        {swapping && result && <div><CodeBox label="After replacing" readOnly value={result.r.swapped ?? ""} data-testid="swapped" className="h-32" /><CopyButton className="mt-3" text={result.r.swapped ?? ""} label="Copy result" /></div>}
        {hits.length > 0 && (
          <div className="max-h-96 overflow-auto border-t border-line-strong"><table className="w-full text-left text-[15px]"><thead><tr className="border-b text-soft"><th className="py-2 pr-4 font-normal">Position</th><th className="py-2 pr-4 font-normal">Match</th><th className="py-2 font-normal">Groups</th></tr></thead>
            <tbody>{hits.slice(0, 200).map((h, i) => <tr key={i} className="border-b align-top font-mono text-[14px]"><td className="py-2 pr-4 text-soft">{h.at}</td><td className="py-2 pr-4 break-all">{h.text || "(empty)"}</td><td className="py-2 break-all">{h.groups.map(([k, v]) => <span key={k} className="mr-4 inline-block"><span className="text-soft">{k}: </span>{v ?? "none"}</span>)}</td></tr>)}</tbody></table></div>
        )}
      </div>
      <div className="lg:sticky lg:top-6 lg:self-start">
        {FLAGS.map(([f, label]) => <Switch key={f} label={label} hint={`Flag ${f}`} checked={flags.includes(f)} onChange={(on) => setFlags(on ? flags + f : flags.replace(f, ""))} />)}
        <Switch label="Replace matches" checked={swapping} onChange={setSwapping} />
        {swapping && <Input label="Replace with" {...plainText} value={swap} onChange={(e) => setSwap(e.target.value)} className="font-mono" hint="$1 or $<name> puts a group back in" />}
      </div>
    </div>
  );
}

function mark(text: string, hits: RegexResult["hits"]) {
  const out = []; let at = 0;
  for (const [i, h] of hits.entries()) {
    if (h.at > at) out.push(text.slice(at, h.at));
    out.push(<mark key={i} className="bg-lime text-on-lime outline outline-1 outline-panel">{h.text}</mark>);
    at = h.at + h.text.length;
  }
  return [...out, text.slice(at, at + 20_000)];
}
