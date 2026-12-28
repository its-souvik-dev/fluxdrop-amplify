"use client";
import { useMemo, useState } from "react";
import { Input, Notice } from "@/components/ui/controls";
import { groups, readNumber, twos } from "@/lib/dev/number";
import { Pick, plainText, Rows } from "./parts";

export function NumberTool() {
  const [text, setText] = useState("255");
  const [base, setBase] = useState("10");
  const n = useMemo(() => readNumber(text, Number(base)), [text, base]);
  return (
    <div>
      <div className="mb-6 grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,280px)]">
        <Input label="Number" {...plainText} value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-lg" />
        <Pick label="Written in" value={base} onChange={setBase} options={[["10", "Decimal"], ["16", "Hexadecimal"], ["2", "Binary"], ["8", "Octal"], ["36", "Base 36"]]} />
      </div>
      {n === null ? text.trim() && <Notice tone="error">That isn’t a whole number in this form.</Notice> : <>
        <Rows rows={[["Decimal", groups(n.toString(), 3, ",")], ["Hexadecimal", n.toString(16).toUpperCase()], ["Binary", groups(n.toString(2), 4, " ")], ["Octal", n.toString(8)], ["Base 36", n.toString(36)]]} />
        <h2 className="mt-10 mb-3 text-[22px] font-semibold">In memory</h2>
        <Rows rows={([8, 16, 32, 64] as const).flatMap((b): [string, string][] => { const v = twos(n, b); return v ? [[`${b}-bit`, `0x${v}`]] : []; })} />
        {twos(n, 64) === null && <p className="text-soft">This is too big for 64 bits.</p>}
      </>}
    </div>
  );
}
