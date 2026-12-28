"use client";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { ZxcvbnFactory } from "@zxcvbn-ts/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/controls";
import { cn } from "@/utils/cn";

const LEVEL = ["Very easy to guess", "Easy to guess", "Could be guessed", "Hard to guess", "Very hard to guess"];
const SPEEDS: [string, string, number][] = [
  ["A website that limits tries", "100 an hour", 100 / 3600],
  ["A website that doesn’t", "10 a second", 10],
  ["A stolen database, well protected", "10,000 a second", 1e4],
  ["A stolen database, poorly protected", "100 billion a second", 1e11],
];

function howLong(seconds: number): string {
  if (seconds < 1) return "Instantly";
  const units: [number, string][] = [[60, "second"], [3600, "minute"], [86400, "hour"], [2629800, "day"], [31557600, "month"], [3155760000, "year"]];
  let size = 1;
  for (const [limit, name] of units) {
    if (seconds < limit) { const n = Math.round(seconds / size); return `${n} ${name}${n === 1 ? "" : "s"}`; }
    size = limit === 3155760000 ? size : limit;
  }
  const years = seconds / 31557600;
  return years < 1e6 ? `${Math.round(years).toLocaleString("en")} years` : years < 1e9 ? `${Math.round(years / 1e6)} million years` : "Billions of years";
}

export function PasswordChecker() {
  const [checker, setChecker] = useState<ZxcvbnFactory | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [show, setShow] = useState(false);
  const value = useDeferredValue(text);

  useEffect(() => {
    Promise.all([import("@zxcvbn-ts/core"), import("@zxcvbn-ts/language-common"), import("@zxcvbn-ts/language-en")]).then(([core, common, en]) => {
      setChecker(new core.ZxcvbnFactory({ translations: en.translations, graphs: common.adjacencyGraphs, dictionary: { ...common.dictionary, ...en.dictionary } }));
    }, () => setFailed(true));
  }, []);

  const r = useMemo(() => (checker && value ? checker.check(value.slice(0, 256)) : null), [checker, value]);
  const facts: [string, boolean][] = [["12 characters or more", value.length >= 12], ["Lowercase letter", /\p{Ll}/u.test(value)], ["Uppercase letter", /\p{Lu}/u.test(value)], ["Number", /\d/.test(value)], ["Symbol or space", /[^\p{L}\d]/u.test(value)]];

  return (
    <div className="max-w-[900px]">
      <div className="relative">
        <Input label="Password to check" type={show ? "text" : "password"} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" spellCheck={false} className="h-14 pr-14 font-mono text-lg" hint="It’s checked on this page and never sent or saved." />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute top-[33px] right-1 grid size-12 place-items-center">{show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>
      </div>
      {failed && <p role="alert" className="mt-4 text-danger">The word lists didn’t load. Check your connection and reload the page.</p>}
      <div className="mt-8" aria-live="polite">
        <p className="text-[28px] leading-tight font-semibold sm:text-[40px]" data-testid="strength">{r ? LEVEL[r.score] : checker || failed ? "Type a password to see how it holds up" : "Loading word lists…"}</p>
        <div className="mt-4 flex gap-1.5" aria-hidden="true">{LEVEL.map((l, i) => <span key={l} className={cn("h-2.5 flex-1", r && i <= r.score ? (r.score < 2 ? "bg-danger" : r.score === 4 ? "bg-lime ring-1 ring-ink" : "bg-ink") : "bg-line")} />)}</div>
        {r && (r.feedback.warning || r.feedback.suggestions.length > 0) && <p className="mt-4 max-w-[66ch] text-lg text-soft">{[r.feedback.warning, ...r.feedback.suggestions].filter(Boolean).map((s) => s!.replace(/([^.!?])$/, "$1.")).join(" ")}</p>}
      </div>
      {r && (
        <div className="mt-10 grid gap-10 md:grid-cols-[1.6fr_1fr]">
          <section>
            <h2 className="mb-2 text-xl font-semibold">Time to guess it</h2>
            <dl className="border-t">{SPEEDS.map(([k, note, rate]) => <div key={k} className="flex items-baseline justify-between gap-4 border-b py-3"><dt>{k}<span className="block text-sm text-soft">{note}</span></dt><dd className="shrink-0 text-right font-medium">{howLong(r.guesses / 2 / rate)}</dd></div>)}</dl>
          </section>
          <section>
            <h2 className="mb-2 text-xl font-semibold">What sites ask for</h2>
            <ul className="border-t">{facts.map(([k, yes]) => <li key={k} className="flex justify-between border-b py-3"><span>{k}</span><span className={yes ? "font-medium" : "text-soft"}>{yes ? "Yes" : "No"}</span></li>)}</ul>
          </section>
        </div>
      )}
      <div className="mt-10 flex flex-wrap items-center gap-4"><Button asChild variant="outline"><Link href="/tools/password-generator/">Make a strong one</Link></Button><p className="max-w-[52ch] text-sm text-soft">These are estimates. A strong password that has leaked before is still unsafe, and this page can’t check for leaks.</p></div>
    </div>
  );
}
