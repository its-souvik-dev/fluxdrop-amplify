"use client";
import { Check, Copy, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented, Slider, Switch } from "@/components/ui/controls";
import { copyText } from "@/lib/download";
import { makePassphrase, makePassword, type SetName } from "@/lib/random";
import { Workbench } from "../shared/tool-page";

const strength = (bits: number) => bits < 50 ? "Weak. Fine only where guesses are limited." : bits < 70 ? "Good for everyday accounts." : bits < 100 ? "Strong. Good for a password manager or encrypted file." : "Very strong. More length won’t matter in practice.";

export function PasswordTool() {
  const [mode, setMode] = useState<"words" | "characters">("words");
  const [words, setWords] = useState(6);
  const [sep, setSep] = useState("-");
  const [caps, setCaps] = useState(false);
  const [num, setNum] = useState(false);
  const [length, setLength] = useState(20);
  const [sets, setSets] = useState<Record<SetName, boolean>>({ lower: true, upper: true, digits: true, symbols: true });
  const [easy, setEasy] = useState(false);
  const [out, setOut] = useState({ value: "", bits: 0 });
  const [copied, setCopied] = useState(false);

  const make = useCallback(() => {
    setCopied(false);
    setOut(mode === "words" ? makePassphrase(words, sep, caps, num) : makePassword(length, (Object.keys(sets) as SetName[]).filter((s) => sets[s]), easy));
  }, [mode, words, sep, caps, num, length, sets, easy]);
  useEffect(make, [make]);

  return (
    <Workbench
      controls={
        <>
          <Segmented label="Type" value={mode} onChange={setMode} options={[{ value: "words", label: "Words" }, { value: "characters", label: "Characters" }]} />
          {mode === "words" ? (
            <>
              <Slider label="Words" value={words} onChange={setWords} min={3} max={12} />
              <Segmented label="Between words" value={sep} onChange={setSep} options={[{ value: "-", label: "Dash" }, { value: ".", label: "Dot" }, { value: " ", label: "Space" }]} />
              <div><Switch label="Capital letters" checked={caps} onChange={setCaps} /><Switch label="Add a number" checked={num} onChange={setNum} /></div>
            </>
          ) : (
            <>
              <Slider label="Length" value={length} onChange={setLength} min={6} max={64} />
              <div>
                {([["lower", "Lowercase"], ["upper", "Uppercase"], ["digits", "Numbers"], ["symbols", "Symbols"]] as const).map(([k, l]) => (
                  <Switch key={k} label={l} checked={sets[k]} onChange={(v) => { const n = { ...sets, [k]: v }; if (Object.values(n).some(Boolean)) setSets(n); }} />
                ))}
                <Switch label="Skip lookalikes" hint="Leaves out I, l, 1, O and 0" checked={easy} onChange={setEasy} />
              </div>
            </>
          )}
        </>
      }
    >
      <div className="flex min-h-[340px] flex-col justify-between gap-8 border bg-panel p-6 sm:p-10">
        <output className="min-h-[3em] font-mono text-[clamp(22px,3.4vw,36px)] leading-snug break-words" data-testid="password">{out.value}</output>
        <div>
          <p className="mb-5 text-soft" aria-live="polite"><span className="font-mono text-ink">{Math.floor(out.bits)} bits</span>. {strength(out.bits)}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={async () => setCopied(await copyText(out.value))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
            <Button size="lg" variant="quiet" onClick={make}><RefreshCw />Make another</Button>
          </div>
        </div>
      </div>
    </Workbench>
  );
}
