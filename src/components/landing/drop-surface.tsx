"use client";
import { gsap } from "gsap";
import { ArrowRight, Plus, Send, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { INTRODUCER } from "@/config/introducer";
import { kindOf, toolsFor } from "@/config/tools";
import { usePageDrop } from "@/hooks/use-file-drop";
import { inspect } from "@/lib/image-metadata";
import { useTransfer } from "@/stores/transfer";
import { useTray } from "@/stores/tray";
import { cn } from "@/utils/cn";
import { formatBytes, plural } from "@/utils/format";

export function DropSurface() {
  const { files, add, remove, clear } = useTray();
  const queue = useTransfer((s) => s.queue);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const over = usePageDrop(add);
  const located = useLocationCheck(files);
  const has = files.length > 0;

  useEffect(() => {
    if (!has || !root.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The two halves part along the cut, then settle: the file on one side, what you can do on the other.
    const ctx = gsap.context(() => {
      gsap.from(".slip-a", { x: -36, duration: 0.5, ease: "power3.out", clearProps: "transform" });
      gsap.from(".slip-b", { x: 36, duration: 0.5, ease: "power3.out", clearProps: "transform" });
    }, root);
    return () => ctx.revert();
  }, [has]);

  const actions = toolsFor(files.map((f) => f.file)).sort((a, b) => Number(b.slug === "remove-metadata" && located.length > 0) - Number(a.slug === "remove-metadata" && located.length > 0)).slice(0, 5);
  const send = () => { queue(files.map((f) => f.file)); router.push("/drop/"); };

  return (
    <section ref={root} className="slip">
      <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="home-input"
        onChange={(e) => { add(e.target.files ?? []); e.target.value = ""; }} />

      <div className="slip-a flex flex-col bg-panel p-6 sm:p-10 lg:p-12">
        {has ? (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="text-[34px] leading-tight font-semibold sm:text-[44px]">{plural(files.length, "file")}</h1>
              <span className="font-mono text-[15px] text-soft">{formatBytes(files.reduce((n, f) => n + f.file.size, 0))}</span>
            </div>
            <ul className="mt-5 max-h-[290px] overflow-y-auto border-y lg:max-w-[88%]">
              {files.map(({ id, file }) => (
                <li key={id} className="flex items-center gap-3 border-b py-1 last:border-0">
                  <Thumb file={file} />
                  <span className="min-w-0 grow truncate text-[15px]">{file.name}</span>
                  <span className="shrink-0 font-mono text-sm text-soft">{formatBytes(file.size)}</span>
                  <Button variant="ghost" size="icon" aria-label={`Remove ${file.name}`} onClick={() => remove(id)}><X /></Button>
                </li>
              ))}
            </ul>
            {located.length > 0 && (
              <p className="mt-4 max-w-[46ch] text-[15px]" data-testid="location-warning">
                <strong className="font-medium">{located.length === 1 ? `${located[0]} shows where it was taken.` : `${located.length} photos show where they were taken.`}</strong> Remove that before you share.
              </p>
            )}
            <div className="mt-auto flex gap-2 pt-6">
              <Button variant="quiet" onClick={() => input.current?.click()}><Plus />Add more</Button>
              <Button variant="ghost" onClick={clear}>Clear</Button>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-[clamp(52px,7.6vw,104px)] leading-[0.94] font-semibold tracking-[-0.055em]">Drop it.<br />Fix it.<br />Send it.</h1>
            <p className="mt-auto max-w-[40ch] pt-10 text-lg leading-relaxed text-soft lg:max-w-[34ch]">
              {INTRODUCER ? "Tools work inside this browser. To share, send up to 1 GB with a six-digit code, or go straight to a nearby device. No account." : "Your files stay in this browser, or go straight to a device you connect. No account, no uploads."}
            </p>
          </>
        )}
      </div>

      <div className="slip-b on-lime bg-lime text-on-lime">
        {has ? (
          <div className="flex h-full flex-col justify-center p-6 pt-10 sm:p-10 lg:py-10 lg:pr-10 lg:pl-6">
            <h2 className="mb-3 text-2xl font-semibold lg:pl-10">What next?</h2>
            <ul>
              <li className="border-b border-on-lime/25">
                <button onClick={send} className="group flex min-h-14 w-full items-center justify-between gap-3 text-left text-lg font-medium">
                  {INTRODUCER ? "Send with a code" : "Send to a device"}<Send className="size-5" />
                </button>
              </li>
              {actions.map((t) => (
                <li key={t.slug} className="border-b border-on-lime/25 last:border-0">
                  <Link href={`/tools/${t.slug}/`} className="group flex min-h-14 items-center justify-between gap-3 text-lg">
                    {t.name}<ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className={cn("flex h-full min-h-[320px] flex-col justify-center gap-6 p-6 pt-12 transition-colors sm:p-10 lg:pl-16", over && "bg-white/35")}>
            <div>
              <h2 className="text-[34px] leading-tight font-semibold sm:text-[42px]">{over ? "Let go to add them" : "Drop files here"}</h2>
              <p className="mt-2 text-lg">Photos, PDFs, folders, anything. Pasting works too.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button variant="ink" size="lg" onClick={() => input.current?.click()}><Plus />Choose files</Button>
              <Button asChild size="lg" variant="outline" className="border-on-lime hover:bg-on-lime/10"><Link href={INTRODUCER ? "/drop/#receive" : "/drop/"}>{INTRODUCER ? "Receive files" : "Connect a device"}</Link></Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (kindOf(file) !== "image" || file.size > 40_000_000) return;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.slice(0, 4) : "file";
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-raised font-mono text-[13px] text-soft">
      {url ? <img src={url} alt="" className="size-full object-cover" onError={() => setUrl(undefined)} /> : ext}
    </span>
  );
}

function useLocationCheck(files: { id: string; file: File }[]) {
  const [found, setFound] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let live = true;
    (async () => {
      for (const { id, file } of files) {
        if (id in found || kindOf(file) !== "image" || file.size > 60_000_000) continue;
        let hit = false;
        try { hit = !!inspect(new Uint8Array(await file.arrayBuffer())).location; } catch { /* Not a photo we can read. */ }
        if (!live) return;
        setFound((f) => ({ ...f, [id]: hit }));
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files]);
  return files.filter((f) => found[f.id]).map((f) => f.file.name);
}
