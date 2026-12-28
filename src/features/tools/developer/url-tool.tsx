"use client";
import { ArrowUpDown } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Segmented, Switch } from "@/components/ui/controls";
import { CodeBox, CopyButton, Rows } from "./parts";

export function UrlTool() {
  const [mode, setMode] = useState<"encode" | "decode">("decode");
  const [whole, setWhole] = useState(false);
  const [text, setText] = useState("https://example.com/search?q=caf%C3%A9%20near%20me&page=2#results");
  const r = useMemo((): { out: string; error?: string } => {
    try { return { out: mode === "encode" ? (whole ? encodeURI(text) : encodeURIComponent(text)) : decodeURIComponent(text) }; } catch { return { out: "", error: mode === "encode" ? "This text has a broken character, such as half an emoji." : "A % here isn’t followed by a valid code." }; }
  }, [text, mode, whole]);
  const url = useMemo(() => { try { const u = new URL(text.trim()); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; } }, [text]);
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="w-full max-w-[300px]"><Segmented label="What to do" hideLabel value={mode} onChange={setMode} options={[{ value: "encode", label: "Encode" }, { value: "decode", label: "Decode" }]} /></div>
        <Button variant="quiet" disabled={!r.out} onClick={() => { setText(r.out); setMode(mode === "encode" ? "decode" : "encode"); }}><ArrowUpDown />Swap</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CodeBox label={mode === "encode" ? "Text" : "Encoded"} value={text} onChange={(e) => setText(e.target.value)} className="h-44 break-all" />
        <CodeBox label={mode === "encode" ? "Encoded" : "Text"} readOnly value={r.out} data-testid="url-out" className="h-44 break-all" />
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[420px]" aria-live="polite">{r.error && <Notice tone="error">{r.error}</Notice>}{mode === "encode" && <Switch label="This is a whole address" hint="Keeps : / ? & and = as they are" checked={whole} onChange={setWhole} />}</div>
        <CopyButton text={r.out} label="Copy result" />
      </div>
      {url && <section className="mt-10"><h2 className="mb-3 text-[22px] font-semibold">Inside this address</h2>
        <Rows rows={[["Site", url.host], ["Path", url.pathname], ...[...url.searchParams].map(([k, v], i): [string, string] => [`${[...url.searchParams.keys()].indexOf(k) === i ? k : `${k} (${i + 1})`}`, v]), ...(url.hash ? [["After #", url.hash.slice(1)] as [string, string]] : [])]} /></section>}
    </div>
  );
}
