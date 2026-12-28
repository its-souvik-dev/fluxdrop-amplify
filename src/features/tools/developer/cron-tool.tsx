"use client";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Notice } from "@/components/ui/controls";
import { readCron } from "@/lib/dev/cron";
import { ago, inZone } from "@/lib/dev/time";
import { CopyButton, Pick, plainText } from "./parts";
import { ZONES } from "./time-tool";

const COMMON = [["Every 5 minutes", "*/5 * * * *"], ["Every hour", "0 * * * *"], ["Daily at midnight", "0 0 * * *"], ["Weekdays at 9", "0 9 * * 1-5"], ["Mondays at 8", "0 8 * * 1"], ["First of the month", "0 0 1 * *"]] as const;

export function CronTool() {
  const [text, setText] = useState("0 9 * * 1-5");
  const [zone, setZone] = useState(ZONES[0]![0]);
  const r = useMemo(() => { try { return { ok: readCron(text, zone) }; } catch (e) { return { error: (e as Error).message }; } }, [text, zone]);
  return (
    <div>
      <div className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,280px)]">
        <Input label="Schedule" {...plainText} value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-lg" />
        <CopyButton text={r.ok ? text.trim() : ""} variant="outline" />
        <Pick label="Time zone" value={zone} onChange={setZone} options={ZONES} />
      </div>
      <p className="mt-2 text-sm text-soft">Minute, hour, day of the month, month, day of the week. * means every.</p>
      <div className="mt-4 flex flex-wrap gap-2">{COMMON.map(([l, v]) => <Button key={v} variant="quiet" aria-pressed={text.trim() === v} onClick={() => setText(v)}>{l}</Button>)}</div>
      <div className="mt-8" aria-live="polite">
        {r.ok ? <><h2 className="text-[26px] leading-tight font-semibold sm:text-[32px]" data-testid="cron-says">{r.ok.says}</h2><h3 className="mt-8 mb-2 text-lg font-semibold">Next runs</h3>
          <ol className="border-t border-line-strong" data-testid="cron-next">{r.ok.next.map((t) => <li key={t} className="flex flex-wrap justify-between gap-x-6 border-b py-3"><span>{inZone(t, zone)}</span><span className="text-soft">{ago(t)}</span></li>)}</ol></>
          : text.trim() ? <Notice tone="error">{r.error}</Notice> : null}
      </div>
    </div>
  );
}
