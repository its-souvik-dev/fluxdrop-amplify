"use client";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Segmented, Slider } from "@/components/ui/controls";
import { type IdKind, makeId, readId } from "@/lib/dev/ids";
import { CodeBox, CopyButton, plainText, SaveButton } from "./parts";

const ABOUT: Record<IdKind, string> = {
  v4: "Completely random. The usual choice.", v7: "Starts with the time, so new ones sort last. Good for database keys.",
  ulid: "Like version 7, but shorter, with no dashes.", nano: "Short, and safe in web addresses.",
};
export function IdTool() {
  const [kind, setKind] = useState<IdKind>("v4");
  const [count, setCount] = useState(5);
  const [list, setList] = useState<string[]>([]);
  const [check, setCheck] = useState("");
  const make = useCallback(() => setList(Array.from({ length: count }, () => makeId(kind))), [kind, count]);
  useEffect(make, [make]);
  const read = readId(check), text = list.join("\n");
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
      <div>
        <CodeBox label="Your IDs" readOnly value={text} data-testid="ids" className="h-64 text-[15px]" />
        <div className="mt-4 flex flex-wrap gap-2"><CopyButton text={text} label={count > 1 ? "Copy all" : "Copy"} /><Button variant="outline" onClick={make}><RefreshCw />Make new ones</Button><SaveButton text={text} name="ids.txt" /></div>
      </div>
      <div className="grid gap-6 self-start">
        <div><Segmented label="Kind" value={kind} onChange={setKind} options={[{ value: "v4", label: "UUID v4" }, { value: "v7", label: "UUID v7" }, { value: "ulid", label: "ULID" }, { value: "nano", label: "Nano ID" }]} /><p className="mt-2 text-sm text-soft">{ABOUT[kind]}</p></div>
        <Slider label="How many" value={count} onChange={setCount} min={1} max={500} />
        <div className="border-t pt-5"><Input label="Check an ID" {...plainText} value={check} onChange={(e) => setCheck(e.target.value)} placeholder="Paste a UUID or ULID" className="font-mono" />
          <p className="mt-2 text-[15px]" aria-live="polite" data-testid="id-says">{!check.trim() ? "" : !read ? "This isn’t a UUID or ULID." : `${read.name}${read.time === undefined ? "" : `, made ${new Date(read.time).toLocaleString()}`}.`}</p></div>
      </div>
    </div>
  );
}
