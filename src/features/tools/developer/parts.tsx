"use client";
import { Check, Copy, Download } from "lucide-react";
import { type ComponentProps, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { copyText, saveFile } from "@/lib/download";
import { cn } from "@/utils/cn";

export const plainText = { spellCheck: false, autoCapitalize: "off", autoCorrect: "off", autoComplete: "off" } as const;

export function CodeBox({ label, className, ...props }: ComponentProps<"textarea"> & { label: string }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-[15px] font-medium">{label}</label>
      <textarea id={id} {...plainText} className={cn("block h-[min(46vh,420px)] w-full resize-y rounded-[6px] border border-line-strong bg-panel p-4 font-mono text-[14px] leading-relaxed text-ink placeholder:text-soft max-sm:text-base", className)} {...props} />
    </div>
  );
}

export function CopyButton({ text, label = "Copy", what, ...props }: { text: string; label?: string; /** Said to screen readers when several buttons read the same. */ what?: string } & Omit<ComponentProps<typeof Button>, "children" | "onClick">) {
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 1500); return () => clearTimeout(t); }, [copied]);
  return <Button disabled={!text} aria-label={what && `Copy ${what}`} {...props} onClick={async () => setCopied(await copyText(text))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : label}</Button>;
}
export const SaveButton = ({ text, name }: { text: string; name: string }) => <Button variant="outline" disabled={!text} onClick={() => saveFile(new Blob([text], { type: "text/plain" }), name)}><Download />Save</Button>;

/** Named results, one per line, each with its own copy button. */
export function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="border-t border-line-strong">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b py-2 sm:grid-cols-[150px_minmax(0,1fr)_auto]">
          <dt className="text-[15px] text-soft max-sm:col-span-2">{k}</dt>
          <dd className="font-mono text-[15px] break-all" data-row={k}>{v}</dd>
          <CopyButton text={v} what={k} variant="quiet" />
        </div>
      ))}
    </dl>
  );
}
export function Pick<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  const id = useId();
  return <div><label htmlFor={id} className="mb-2 block text-[15px] font-medium">{label}</label><select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className="h-11 w-full rounded-[6px] border border-line-strong bg-panel px-3 text-base">{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
}
