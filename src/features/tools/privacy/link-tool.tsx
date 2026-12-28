"use client";
import { Check, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice } from "@/components/ui/controls";
import { copyText } from "@/lib/download";
import { inspectLink, type LinkReport } from "@/lib/link";
import { cn } from "@/utils/cn";

const TRY = [["A fake sign-in page", "http://paypal.com.account-verify.example.com/login?utm_source=mail"], ["A shortened link", "https://bit.ly/3xYz"], ["A link with tracking", "https://www.example.com/shoes?color=red&utm_source=news&fbclid=IwAR0"]] as const;

export function LinkTool() {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const { report, error } = useMemo((): { report?: LinkReport; error?: string } => {
    if (!text.trim()) return {};
    try { return { report: inspectLink(text) }; } catch (e) { return { error: (e as Error).message }; }
  }, [text]);
  const danger = report?.findings.some((f) => f.level === "danger");
  const warn = report?.findings.some((f) => f.level === "warn");

  return (
    <div className="max-w-[900px]">
      <Input label="Link to check" value={text} onChange={(e) => { setText(e.target.value); setCopied(false); }} placeholder="Paste it here. It won’t be opened." autoComplete="off" spellCheck={false} className="h-14 font-mono" />
      {!text && <div className="mt-4 flex flex-wrap items-center gap-2"><span className="text-soft">Try</span>{TRY.map(([l, u]) => <Button key={l} variant="quiet" onClick={() => setText(u)}>{l}</Button>)}</div>}
      <div className="mt-8" aria-live="polite">
        {error && <Notice tone="error">{error}</Notice>}
        {report && (
          <>
            <p className="text-soft">This link goes to</p>
            <p className="mt-1 text-[28px] leading-tight font-semibold break-all sm:text-[40px]" data-testid="site">
              {report.host.endsWith(report.site) && !report.host.includes("xn--") ? <><span className="text-soft">{report.host.slice(0, -report.site.length)}</span>{report.site}</> : report.shownHost}
            </p>
            <p className={cn("mt-4 inline-block px-3 py-1.5 text-lg font-medium", danger ? "bg-danger text-bg" : warn ? "bg-raised" : "bg-lime text-on-lime")} data-testid="verdict">{danger ? "Don’t open this" : warn ? "Be careful" : "No warning signs"}</p>
            <ul className="mt-6 border-t">{report.findings.map((f) => <li key={f.title} className="grid gap-x-8 border-b py-4 sm:grid-cols-[1fr_1.4fr]"><strong className={cn("font-medium", f.level === "danger" && "text-danger")}>{f.title}</strong><span className="text-soft">{f.detail}</span></li>)}</ul>
            {report.inner && <Button className="mt-4" variant="quiet" onClick={() => setText(report.inner!)}>Check the link inside it</Button>}
            <h2 className="mt-10 mb-2 text-xl font-semibold">{report.removed.length ? "Without tracking" : "Clean link"}</h2>
            <div className="flex items-start gap-3 border bg-panel p-4"><p className="min-w-0 grow font-mono text-[15px] break-all" data-testid="clean">{report.clean}</p><Button variant="quiet" onClick={async () => setCopied(await copyText(report.clean))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button></div>
            <p className="mt-2 text-sm text-soft">{report.removed.length ? `Removed ${report.removed.join(", ")}.` : "It has no known tracking codes."} Only the address was checked. The page itself wasn’t opened.</p>
          </>
        )}
      </div>
    </div>
  );
}
