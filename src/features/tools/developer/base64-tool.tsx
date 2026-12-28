"use client";
import { ArrowUpDown, Check, Copy, Download, FileUp } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Segmented, Switch, TextArea } from "@/components/ui/controls";
import { usePageDrop } from "@/hooks/use-file-drop";
import { asText, decodeBytes, encodeBytes } from "@/lib/base64";
import { copyText, saveFile } from "@/lib/download";
import { formatBytes } from "@/utils/format";

const MAX = 20e6;
const SHOWN = 200_000;

export function Base64Tool() {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [text, setText] = useState("Hello, সবাই 👋");
  const [file, setFile] = useState<{ name: string; type: string; bytes: Uint8Array } | null>(null);
  const [safe, setSafe] = useState(false);
  const [uri, setUri] = useState(false);
  const [tooBig, setTooBig] = useState(false);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const read = async (f?: File) => {
    if (!f) return;
    setTooBig(f.size > MAX);
    if (f.size > MAX) return;
    if (mode === "decode") return setText(await f.text());
    setFile({ name: f.name, type: f.type || "application/octet-stream", bytes: new Uint8Array(await f.arrayBuffer()) });
  };
  usePageDrop((f) => void read(f[0]));

  const r = useMemo((): { out: string; bytes?: Uint8Array<ArrayBuffer>; error?: string } => {
    if (mode === "encode") {
      const out = encodeBytes(file?.bytes ?? new TextEncoder().encode(text), safe && !uri);
      return { out: uri && file ? `data:${file.type};base64,${out}` : out };
    }
    if (!text.trim()) return { out: "" };
    try { const bytes = decodeBytes(text); const t = asText(bytes); return t === null ? { out: "", bytes } : { out: t }; } catch (e) { return { out: "", error: (e as Error).message }; }
  }, [mode, text, file, safe, uri]);

  const swap = () => { if (r.out) setText(r.out); setFile(null); setMode(mode === "encode" ? "decode" : "encode"); };
  const change = (m: "encode" | "decode") => { if (m !== mode) { setFile(null); setMode(m); } };

  return (
    <div>
      <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="b64-input" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="w-full max-w-[300px]"><Segmented label="What to do" hideLabel value={mode} onChange={change} options={[{ value: "encode", label: "Encode" }, { value: "decode", label: "Decode" }]} /></div>
        <div className="flex gap-2"><Button variant="quiet" onClick={() => input.current?.click()}><FileUp />Use a file</Button><Button variant="quiet" onClick={swap} disabled={!r.out}><ArrowUpDown />Swap</Button></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {file ? (
          <div className="flex min-h-72 flex-col justify-end border bg-panel p-6"><p className="text-xl font-semibold break-words">{file.name}</p><p className="font-mono text-soft">{formatBytes(file.bytes.length)}</p><Button variant="quiet" className="mt-4 self-start" onClick={() => setFile(null)}>Use text instead</Button></div>
        ) : <TextArea label={mode === "encode" ? "Text" : "Base64"} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} className="min-h-72 font-mono text-[14px] break-all max-sm:text-base" />}
        <TextArea label={mode === "encode" ? "Base64" : "Text"} readOnly value={r.out.slice(0, SHOWN)} spellCheck={false} data-testid="b64-out" className="min-h-72 font-mono text-[14px] break-all max-sm:text-base" />
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[420px]" aria-live="polite">
          {tooBig && <Notice tone="error">Files up to 20 MB work here.</Notice>}
          {r.error && <Notice tone="error">{r.error}</Notice>}
          {r.bytes && <Notice>This decodes to a file, not text: {formatBytes(r.bytes.length)}.</Notice>}
          {mode === "encode" && !uri && <Switch label="Safe for web addresses" hint="Uses - and _ and leaves out =" checked={safe} onChange={setSafe} />}
          {file && <Switch label="As a data link" hint="Ready to use in HTML or CSS" checked={uri} onChange={setUri} />}
          {r.out.length > SHOWN && <p className="text-sm text-soft">Showing the start. Copy and Save include all of it.</p>}
          {mode === "encode" && <p className="text-sm text-soft">Base64 isn’t encryption. Anyone can turn it back.</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" disabled={!r.out && !r.bytes} onClick={() => saveFile(new Blob([r.bytes ?? r.out]), r.bytes ? "decoded.bin" : mode === "encode" ? "encoded.txt" : "decoded.txt")}><Download />Save</Button>
          <Button disabled={!r.out} onClick={async () => { setCopied(await copyText(r.out)); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy result"}</Button>
        </div>
      </div>
    </div>
  );
}
