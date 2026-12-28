"use client";
import { Clock } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice } from "@/components/ui/controls";
import { ago, inZone, readTime } from "@/lib/dev/time";
import { Pick, plainText, Rows } from "./parts";

export const ZONES = (() => { const here = Intl.DateTimeFormat().resolvedOptions().timeZone; return [...new Set([here, "UTC", ...Intl.supportedValuesOf("timeZone")])].map((z) => [z, z === here ? `${z.replace(/_/g, " ")} (yours)` : z.replace(/_/g, " ")] as const); })();

export function TimeTool() {
  const [text, setText] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [zone, setZone] = useState(ZONES[0]![0]);
  const t = useMemo(() => readTime(text), [text]);
  return (
    <div>
      <div className="mb-6 grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,280px)]">
        <Input label="Timestamp or date" {...plainText} value={text} onChange={(e) => setText(e.target.value)} placeholder="1700000000 or 2026-01-31 14:30" className="font-mono" />
        <Button variant="outline" onClick={() => setText(String(Math.floor(Date.now() / 1000)))}><Clock />Now</Button>
        <Pick label="Time zone" value={zone} onChange={setZone} options={ZONES} />
      </div>
      {t ? (
        <>
          <p className="mb-5 text-soft">{t.unit ? `Read as ${t.unit} since 1970.` : "Read as a date. Without a time zone in the text, yours is used."}</p>
          <Rows rows={[["In that zone", inZone(t.ms, zone)], ["UTC", inZone(t.ms, "UTC")], ["ISO 8601", new Date(t.ms).toISOString()], ["Seconds", String(Math.floor(t.ms / 1000))], ["Milliseconds", String(t.ms)], ["From now", ago(t.ms)]]} />
        </>
      ) : text.trim() ? <Notice tone="error">That isn’t a timestamp or a date this browser can read. Try 2026-01-31 14:30.</Notice> : null}
    </div>
  );
}
