"use client";
import { Camera, Check, Copy, Download, ImageIcon } from "lucide-react";
import { useDeferredValue, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CameraScanner } from "@/components/ui/camera-scanner";
import { Input, Notice, Segmented, TextArea } from "@/components/ui/controls";
import { Qr } from "@/components/ui/qr";
import { usePageDrop } from "@/hooks/use-file-drop";
import { copyText, saveFile } from "@/lib/download";
import { qrPath, readQr } from "@/lib/qr";
import { Workbench } from "../shared/tool-page";

const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");

export function QrTool() {
  const [mode, setMode] = useState<"make" | "read">("make");
  return (
    <>
      <div className="mb-6 max-w-[340px]"><Segmented label="What to do" hideLabel value={mode} onChange={setMode} options={[{ value: "make", label: "Create" }, { value: "read", label: "Read" }]} /></div>
      {mode === "make" ? <Make /> : <Read />}
    </>
  );
}

function Make() {
  const [kind, setKind] = useState<"text" | "wifi">("text");
  const [text, setText] = useState("https://");
  const [ssid, setSsid] = useState("");
  const [pass, setPass] = useState("");
  const [ecc, setEcc] = useState<"L" | "M" | "H">("M");
  const raw = kind === "text" ? text : ssid ? `WIFI:T:${pass ? "WPA" : "nopass"};S:${esc(ssid)};${pass ? `P:${esc(pass)};` : ""};` : "";
  const value = useDeferredValue(raw.trim());
  let art: { size: number; d: string } | null = null;
  try { art = value ? qrPath(value, ecc) : null; } catch { /* Too long; explained below. */ }

  const svg = () => new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${art!.size} ${art!.size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${art!.size}v${art!.size}H0z"/><path d="${art!.d}"/></svg>`], { type: "image/svg+xml" });
  const png = async () => {
    const k = Math.ceil(1024 / art!.size);
    const c = document.createElement("canvas");
    c.width = c.height = art!.size * k;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.scale(k, k); x.fillStyle = "#000"; x.fill(new Path2D(art!.d));
    c.toBlob((b) => b && saveFile(b, "qr-code.png"), "image/png");
  };

  return (
    <Workbench
      controls={
        <>
          <Segmented label="Scan reliability" value={ecc} onChange={setEcc} options={[{ value: "L", label: "Simple" }, { value: "M", label: "Normal" }, { value: "H", label: "Sturdy" }]} />
          <p className="-mt-3 text-sm text-soft">Sturdy codes still scan when scratched or partly covered.</p>
          <Button size="lg" disabled={!art} onClick={png}><Download />Save PNG</Button>
          <Button variant="outline" disabled={!art} onClick={() => saveFile(svg(), "qr-code.svg")}>Save SVG for print</Button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Segmented label="Contents" value={kind} onChange={setKind} options={[{ value: "text", label: "Link or text" }, { value: "wifi", label: "Wi-Fi" }]} />
          {kind === "text" ? <TextArea label="Link or text" value={text} onChange={(e) => setText(e.target.value)} /> : (
            <>
              <Input label="Network name" value={ssid} onChange={(e) => setSsid(e.target.value)} autoComplete="off" />
              <Input label="Password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="off" hint="Anyone who scans the code can join and see this." />
            </>
          )}
        </div>
        <div>
          {art ? <Qr text={value} ecc={ecc} label="Your QR code" className="border" /> : (
            <div className="grid aspect-square place-items-center border bg-panel p-6 text-center text-soft">{value ? "That’s too long for a QR code. Try shorter text or the Simple setting." : "Your code appears here as you type."}</div>
          )}
        </div>
      </div>
    </Workbench>
  );
}

function Read() {
  const input = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState(false);
  const [found, setFound] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const show = (t: string) => { setFound(t); setCamera(false); setCopied(false); };
  const read = async (file?: File) => {
    if (!file) return;
    setError(""); setFound(null); setCamera(false);
    try {
      const t = await readQr(file);
      if (t) show(t); else setError("No QR code found in that picture. Try one where the code is larger and flat.");
    } catch { setError("That picture couldn’t be read."); }
  };
  usePageDrop((f) => void read(f[0]));
  let link: URL | null = null;
  try { const u = new URL(found ?? ""); if (/^https?:$/.test(u.protocol)) link = u; } catch { /* Plain text. */ }

  return (
    <div className="max-w-[760px]">
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="qr-input" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
      {camera ? <CameraScanner onText={show} className="aspect-[4/3]" /> : !found && (
        <div className="flex min-h-[340px] flex-col justify-end gap-5 border border-dashed border-line-strong bg-panel p-6 sm:p-10">
          <p className="font-display text-[28px] font-semibold tracking-tight sm:text-[34px]">Read a code from a picture or your camera</p>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={() => input.current?.click()}><ImageIcon />Choose a picture</Button>
            <Button size="lg" variant="outline" onClick={() => { setError(""); setCamera(true); }}><Camera />Use camera</Button>
          </div>
        </div>
      )}
      {camera && <Button className="mt-3" variant="quiet" onClick={() => setCamera(false)}>Stop camera</Button>}
      {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
      {found && (
        <div className="border bg-panel p-6 sm:p-10">
          <p className="font-mono text-lg break-words whitespace-pre-wrap" data-testid="qr-text">{found}</p>
          {link && <p className="mt-4">This opens <strong>{link.hostname}</strong>. Only continue if you trust it.</p>}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={async () => setCopied(await copyText(found))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
            {link && <Button asChild variant="outline"><a href={link.href} target="_blank" rel="noopener noreferrer">Open link</a></Button>}
            <Button variant="ghost" onClick={() => setFound(null)}>Read another</Button>
          </div>
        </div>
      )}
    </div>
  );
}
