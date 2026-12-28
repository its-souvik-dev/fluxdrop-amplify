"use client";
import { Check, Copy, Download, FileUp } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Segmented } from "@/components/ui/controls";
import { usePageDrop } from "@/hooks/use-file-drop";
import { copyText, saveFile } from "@/lib/download";
import { pageToText } from "@/lib/web-text";
import { formatBytes, plural, safeName } from "@/utils/format";
import { Workbench } from "../shared/tool-page";

const MAX = 30e6;

export function WebTextTool() {
  const input = useRef<HTMLInputElement>(null);
  const [html, setHtml] = useState("");
  const [scope, setScope] = useState<"main" | "all">("main");
  const [as, setAs] = useState<"markdown" | "text">("markdown");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const read = async (f?: File) => {
    if (!f) return;
    setError("");
    if (f.size > MAX) return setError("That page is over 30 MB. Save it as “HTML only” and try again.");
    if (/\.(mhtml?|webarchive)$/i.test(f.name)) return setError("This browser format isn’t supported. Save the page as “Webpage, HTML only” instead.");
    setHtml(await f.text());
  };
  usePageDrop((f) => void read(f[0]));
  const out = useMemo(() => { if (!html) return null; try { return pageToText(html, scope); } catch { return null; } }, [html, scope]);
  const text = out?.[as] ?? "";
  const bytes = (s: string) => new Blob([s]).size;

  const picker = <input ref={input} type="file" accept=".html,.htm,.xhtml,text/html" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="html-input" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />;
  if (!html) {
    return (
      <div className="max-w-[900px]">
        {picker}
        <label htmlFor="paste-page" className="mb-2 block text-lg font-medium">Copy a page, then paste it here</label>
        <textarea id="paste-page" value="" onChange={() => {}} data-testid="paste-page" onPaste={(e) => {
          if (e.clipboardData.files.length) return;
          e.preventDefault();
          const rich = e.clipboardData.getData("text/html");
          const plainText = e.clipboardData.getData("text/plain");
          if (/^https?:\/\/\S+$/.test(plainText.trim())) return setError("Browsers don’t let one site read another, so a link alone isn’t enough. Open the page, select all, copy it, and paste it here.");
          setError("");
          setHtml(/<(html|body|div|p|article|h\d)[\s>]/i.test(plainText) ? plainText : rich || `<pre>${plainText.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`);
        }} placeholder="On the page you want, select all and copy. Then paste here." className="block min-h-[260px] w-full border border-dashed border-line-strong bg-panel p-6 text-lg placeholder:text-soft" />
        <div className="mt-4 flex flex-wrap items-center gap-4"><Button variant="outline" onClick={() => input.current?.click()}><FileUp />Open a saved page</Button><span className="text-soft">Works with HTML files and page source too.</span></div>
        {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
      </div>
    );
  }
  return (
    <Workbench
      controls={
        <>
          <Segmented label="Keep" value={scope} onChange={setScope} options={[{ value: "main", label: "Main part" }, { value: "all", label: "Everything" }]} />
          <Segmented label="Save as" value={as} onChange={setAs} options={[{ value: "markdown", label: "Markdown" }, { value: "text", label: "Plain text" }]} />
          <Button size="lg" disabled={!text} onClick={async () => { setCopied(await copyText(text)); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
          <Button variant="outline" disabled={!text} onClick={() => saveFile(new Blob([text], { type: "text/plain" }), `${safeName(out?.title || "page")}.${as === "markdown" ? "md" : "txt"}`)}><Download />Save file</Button>
          {text && <p className="text-sm text-soft">{plural(text.trim().split(/\s+/).length, "word")}. {formatBytes(bytes(html))} of page became {formatBytes(bytes(text))}.</p>}
          <Button variant="ghost" onClick={() => setHtml("")}>Start over</Button>
        </>
      }
    >
      {picker}
      {text ? <pre tabIndex={0} aria-label="Result" data-testid="page-text" className="max-h-[70vh] overflow-auto border bg-panel p-5 font-mono text-[14px] leading-relaxed break-words whitespace-pre-wrap sm:p-6">{text}</pre> : <Notice>No readable text was found. Pages built by scripts are often empty when saved, so try copying and pasting the page instead.</Notice>}
    </Workbench>
  );
}
