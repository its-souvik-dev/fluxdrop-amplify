"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & { prompt(): Promise<{ outcome: string }> };
let saved: InstallEvent | null = null;
if (typeof window !== "undefined") addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); saved = e as InstallEvent; dispatchEvent(new Event("fluxdrop-install")); });

export function InstallButton() {
  const [ready, setReady] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const f = () => setReady(!!saved);
    f();
    setIos(/iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches);
    addEventListener("fluxdrop-install", f);
    return () => removeEventListener("fluxdrop-install", f);
  }, []);
  if (ios) return <p className="mt-4 max-w-[52ch] text-soft">To add FluxDrop to your Home Screen, tap Share, then Add to Home Screen.</p>;
  if (!ready) return null;
  return <Button variant="outline" className="mt-3" onClick={async () => { await saved?.prompt(); saved = null; setReady(false); }}>Install as an app</Button>;
}
