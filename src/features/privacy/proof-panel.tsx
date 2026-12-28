"use client";
import { Check, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Progress } from "@/components/ui/controls";
import { useTransfer } from "@/stores/transfer";
import { formatBytes, plural } from "@/utils/format";

interface Engines { cache: string; bytes: number; files: string[] }

/** What the browser itself recorded for this visit. */
export function ProofPanel() {
  const sent = useTransfer((s) => s.sentBytes);
  // Browsers don't list these connections with the files, so FluxDrop adds them itself.
  const contacted = useTransfer((s) => s.contacted);
  const [urls, setUrls] = useState<string[]>([]);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const seen = new Set<string>();
    const add = (list: PerformanceEntry[]) => {
      for (const e of list) if (/^https?:/.test(e.name)) seen.add(e.name);
      setUrls([...seen]);
    };
    const po = new PerformanceObserver((l) => add(l.getEntries()));
    po.observe({ type: "resource", buffered: true });
    const net = () => setOnline(navigator.onLine);
    net();
    addEventListener("online", net); addEventListener("offline", net);
    return () => { po.disconnect(); removeEventListener("online", net); removeEventListener("offline", net); };
  }, []);

  const others = new Set([...urls.map((u) => new URL(u)).filter((u) => u.origin !== location.origin).map((u) => u.host), ...contacted]);
  return (
    <div className="border bg-panel">
      <dl className="grid sm:grid-cols-3">
        {[
          ["Other sites contacted", String(others.size), contacted.length ? `For your six-digit code: ${contacted.join(" and ")}` : "Counted by your browser on this visit"],
          ["Sent to devices you paired", formatBytes(sent), "Directly, encrypted, never through us"],
          ["Your connection", online ? "Online" : "Offline", online ? "Try turning it off" : "Everything saved still works"],
        ].map(([k, v, note]) => (
          <div key={k} className="border-b p-6 last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0">
            <dt className="text-[15px] text-soft">{k}</dt>
            <dd className="my-2 font-display text-[44px] leading-none font-semibold tracking-tight" data-testid={k === "Other sites contacted" ? "others" : undefined}>{v}</dd>
            <dd className="text-sm text-soft">{note}</dd>
          </div>
        ))}
      </dl>
      <details className="border-t px-6 py-2">
        <summary className="flex min-h-11 cursor-pointer items-center text-[15px]">Show the {plural(urls.length, "file")} this page loaded</summary>
        <ul className="max-h-64 overflow-y-auto pb-4 font-mono text-[13px] text-soft">{urls.map((u) => <li key={u} className="break-all">{u.replace(typeof location === "undefined" ? "" : location.origin, "")}</li>)}</ul>
      </details>
    </div>
  );
}

export function SaveOffline() {
  const [info, setInfo] = useState<Engines | null>(null);
  const [state, setState] = useState<"checking" | "partial" | "saving" | "done" | "unsupported">("checking");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      if (!("caches" in window) || !("serviceWorker" in navigator)) return setState("unsupported");
      try {
        const e: Engines = await (await fetch("/engines/index.json")).json();
        setInfo(e);
        const have = new Set((await (await caches.open(e.cache)).keys()).map((r) => new URL(r.url).pathname));
        setState(e.files.every((f) => have.has(f)) ? "done" : "partial");
      } catch { setState("partial"); }
    })();
  }, []);

  const save = async () => {
    if (!info) return setError("Connect to the internet once to save the tools.");
    setState("saving"); setError("");
    try {
      await navigator.serviceWorker.ready;
      void navigator.storage?.persist?.();
      const cache = await caches.open(info.cache);
      let done = 0;
      const todo = [...info.files];
      await Promise.all(Array.from({ length: 6 }, async () => {
        for (let f = todo.pop(); f; f = todo.pop()) {
          if (!(await cache.match(f))) await cache.add(f);
          setProgress(++done / info.files.length);
        }
      }));
      setState("done");
    } catch { setState("partial"); setError("Some files didn’t download. Check your connection and try again."); }
  };

  if (state === "unsupported") return <Notice>This browser window can’t save FluxDrop for offline use. A normal, non-private window can.</Notice>;
  return (
    <div className="flex max-w-[460px] flex-col items-start gap-3">
      {state === "done" ? <p className="flex items-center gap-2 text-lg font-medium" role="status" data-testid="offline-ready"><Check className="size-5" />Every tool is saved on this device</p>
        : <Button size="lg" onClick={save} disabled={state !== "partial"}><Download />{state === "saving" ? "Saving…" : `Save every tool${info ? ` (${formatBytes(info.bytes)})` : ""}`}</Button>}
      {state === "saving" && <div className="w-full"><Progress value={progress} label="Saving tools" /></div>}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
