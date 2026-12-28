"use client";
import { Maximize, MonitorUp, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice, Segmented } from "@/components/ui/controls";
import { type ScreenQuality, useTransfer } from "@/stores/transfer";
import { formatDuration } from "@/utils/format";
import { Workbench } from "../shared/tool-page";
import { ConnectButton } from "./connect-first";

function Video({ stream, muted, label }: { stream: MediaStream; muted?: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [silent, setSilent] = useState(!!muted);
  useEffect(() => {
    const v = ref.current!;
    v.srcObject = stream;
    v.muted = !!muted;
    // Browsers may refuse to start with sound until the person taps something.
    v.play().catch(() => { v.muted = true; setSilent(true); void v.play().catch(() => {}); });
    return () => { v.srcObject = null; };
  }, [stream, muted]);
  return (
    <div>
      <video ref={ref} playsInline aria-label={label} data-testid={muted ? "my-screen" : "their-screen"} className="block aspect-video w-full bg-[#0a0d0b] object-contain" />
      {!muted && (
        <div className="mt-3 flex flex-wrap gap-2">
          {silent && <Button onClick={() => { ref.current!.muted = false; setSilent(false); }}><Volume2 />Turn on sound</Button>}
          <Button variant="outline" onClick={() => {
            const v = ref.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
            if (v.requestFullscreen) void v.requestFullscreen(); else v.webkitEnterFullscreen?.();
          }}><Maximize />Full screen</Button>
        </div>
      )}
    </div>
  );
}

export function ScreenTool() {
  const { phase, peerName, myScreen, theirScreen, shareScreen, stopScreen } = useTransfer();
  const [quality, setQuality] = useState<ScreenQuality>("balanced");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const can = !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad/.test(navigator.userAgent);

  useEffect(() => {
    setSeconds(0);
    if (!myScreen) return;
    const from = performance.now();
    const t = setInterval(() => setSeconds((performance.now() - from) / 1000), 1000);
    return () => clearInterval(t);
  }, [myScreen]);

  const start = async () => {
    setError("");
    try { await shareScreen(quality); } catch (e) {
      if ((e as Error).name !== "NotAllowedError") setError("Your screen couldn’t be shared. Try a different window or tab.");
      else setError("Nothing was shared. If you didn’t cancel, allow screen recording for your browser in your computer’s settings.");
    }
  };

  if (phase !== "connected") {
    return (
      <div className="flex min-h-[340px] flex-col justify-end gap-5 border bg-panel p-6 sm:p-10">
        <h2 className="max-w-[20ch] text-[28px] leading-tight font-semibold sm:text-[34px]">Connect the device that will watch</h2>
        <p className="max-w-[56ch] text-lg text-soft">Your screen goes straight to it. {can ? "Phones and tablets can watch, but only computers can share." : "This device can watch. Start sharing from a computer."}</p>
        <div><ConnectButton back="/tools/screen-share/">Connect a device</ConnectButton></div>
      </div>
    );
  }
  if (theirScreen) return <><h2 className="mb-4 text-xl font-semibold">{peerName}’s screen</h2><Video stream={theirScreen} label={`${peerName}’s screen`} /></>;

  return (
    <Workbench
      controls={
        <>
          {!myScreen && can && <Segmented label="Best for" value={quality} onChange={setQuality} options={[{ value: "balanced", label: "Anything" }, { value: "smooth", label: "Video" }, { value: "text", label: "Text" }]} />}
          {myScreen ? <Button size="lg" onClick={stopScreen}>Stop sharing</Button> : <Button size="lg" onClick={start} disabled={!can}><MonitorUp />Choose what to share</Button>}
          <p className="text-sm text-soft">{can ? "To include sound, pick a browser tab and turn on its audio option. Whole-screen sound depends on your computer." : "Phone and tablet browsers can’t share a screen. Start from the computer and it shows up here."}</p>
          {error && <Notice tone="error">{error}</Notice>}
        </>
      }
    >
      {myScreen ? (
        <>
          <Video stream={myScreen} muted label="What you’re sharing" />
          <p className="mt-3 text-lg" role="status">{peerName} can see this. <span className="font-mono text-base text-soft" aria-hidden="true">{formatDuration(seconds)}</span></p>
        </>
      ) : (
        <div className="grid aspect-video place-items-center border bg-panel p-6 text-center">
          <div><p className="font-display text-2xl font-semibold">Connected to {peerName}</p><p className="mt-1 text-soft">Nothing is being shared yet.</p></div>
        </div>
      )}
    </Workbench>
  );
}
