"use client";
import { useEffect, useRef, useState } from "react";
import { readQr } from "@/lib/qr";
import { cn } from "@/utils/cn";

/** Live camera view that reports each QR code it reads. Frames never leave the page. */
export function CameraScanner({ onText, className }: { onText: (text: string) => void; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const cb = useRef(onText);
  useEffect(() => { cb.current = onText; });

  useEffect(() => {
    let stream: MediaStream | undefined;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const tick = async () => {
      const v = video.current;
      if (stop || !v) return;
      if (v.videoWidth) {
        const k = Math.min(1, 1000 / Math.max(v.videoWidth, v.videoHeight));
        canvas.width = v.videoWidth * k;
        canvas.height = v.videoHeight * k;
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        try {
          const text = await readQr(ctx.getImageData(0, 0, canvas.width, canvas.height));
          if (text && !stop) cb.current(text);
        } catch { if (!stop) setError("The code reader couldn't load. Check your connection and try again."); return; }
      }
      if (!stop) timer = setTimeout(tick, 160);
    };
    (async () => {
      try {
        if (!navigator.mediaDevices) throw new DOMException("", "NotFoundError");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 960 } } });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        await video.current!.play();
        void tick();
      } catch (e) {
        if (stop) return;
        const name = e instanceof DOMException ? e.name : "";
        setError(name === "NotAllowedError" ? "Camera access is off. Allow it in your browser's site settings, or paste the code instead."
          : name === "NotFoundError" ? "This device has no camera available. Paste the code instead." : "The camera couldn't start. Another app may be using it.");
      }
    })();
    return () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  return (
    <div className={cn("relative grid place-items-center overflow-hidden bg-[#0a0d0b] text-white", className)}>
      {error ? <p role="alert" className="max-w-[32ch] p-6 text-center">{error}</p> : <video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" aria-label="Camera view" />}
    </div>
  );
}
