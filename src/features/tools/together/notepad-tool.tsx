"use client";
import { Check, Copy, Download, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/controls";
import { copyText, saveFile } from "@/lib/download";
import { MAX_NOTE, noteText, useNotes } from "@/stores/notes";
import { useTransfer } from "@/stores/transfer";
import { cn } from "@/utils/cn";
import { plural, safeName } from "@/utils/format";
import { ConnectButton } from "./connect-first";

const low = (c: number) => c >= 0xdc00 && c <= 0xdfff;

/** A spot that follows the letter before it, so two people typing in the same place don't mix letters. */
const stick = (t: Y.Text, index: number) => Y.createRelativePositionFromTypeIndex(t, index, -1);

/** Where two versions differ: start, how much was removed, and what was put in. */
function change(old: string, next: string): [number, number, string] {
  let a = 0;
  while (a < old.length && a < next.length && old[a] === next[a]) a++;
  let b = 0;
  while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
  // Never cut an emoji in half.
  while (a > 0 && (low(old.charCodeAt(a)) || low(next.charCodeAt(a)))) a--;
  while (b > 0 && (low(old.charCodeAt(old.length - b)) || low(next.charCodeAt(next.length - b)))) b--;
  return [a, old.length - a - b, next.slice(a, next.length - b)];
}

/** Applies only what changed, so the other person's typing is left alone. */
function applyEdit(t: Y.Text, next: string) {
  const old = t.toString();
  if (old === next) return;
  const [at, cut, ins] = change(old, next);
  t.doc!.transact(() => { t.delete(at, cut); t.insert(at, ins); });
}

export function NotepadTool() {
  const { list, live, error, load, create, remove, share, unshare } = useNotes();
  const { phase, peerName } = useTransfer();
  const [id, setId] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);

  useEffect(load, [load]);
  // A note shared from the other device opens by itself.
  useEffect(() => { if (live) setId(live); }, [live]);
  const current = list.find((n) => n.id === id) ?? null;
  const sorted = [...list].sort((a, b) => b.updated - a.updated);

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
      <div className="order-2 lg:order-1">
        <Button className="mb-4 w-full max-lg:hidden" variant="outline" onClick={() => setId(create())}><Plus />New note</Button>
        {sorted.length > 0 && <h2 className="mb-2 text-lg font-semibold">On this device</h2>}
        <ul className={sorted.length ? "border-t" : ""}>
          {sorted.map((n) => (
            <li key={n.id} className="flex items-center border-b">
              {asking === n.id ? (
                <div className="flex grow flex-wrap items-center gap-2 py-2"><span className="w-full text-sm">Delete “{n.title}”? This can’t be undone.</span>
                  <Button variant="outline" className="border-danger text-danger" onClick={() => { remove(n.id); setAsking(null); if (id === n.id) setId(null); }}>Delete</Button><Button variant="ghost" onClick={() => setAsking(null)}>Keep</Button></div>
              ) : (
                <>
                  <button onClick={() => setId(n.id)} aria-current={n.id === id} className={cn("min-h-12 min-w-0 grow truncate text-left hover:underline hover:underline-offset-4", n.id === id ? "font-medium" : "text-soft")}>{n.title}{n.id === live && <span className="ml-2 bg-lime px-1.5 py-0.5 text-sm text-on-lime">Live</span>}</button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${n.title}`} onClick={() => setAsking(n.id)}><Trash2 /></Button>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="order-1 min-w-0 lg:order-2">
        {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
        {current ? (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-lg">{live === current.id ? `Typing together with ${peerName}` : "Only on this device"}</p>
              <div className="flex flex-wrap gap-2">
                {phase !== "connected" ? null : live === current.id ? <Button variant="outline" onClick={unshare}>Stop sharing</Button> : <Button onClick={() => share(current.id)}>Type together with {peerName}</Button>}
                <Button variant="quiet" className="lg:hidden" onClick={() => setId(create())}><Plus />New</Button>
              </div>
            </div>
            <Editor key={current.id} id={current.id} title={current.title} />
            {phase !== "connected" && <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-5"><p className="max-w-[46ch] text-soft">Connect a nearby device to write in the same note at the same time.</p><ConnectButton back="/tools/notepad/">Connect a device</ConnectButton></div>}
          </>
        ) : (
          <div className="flex min-h-[340px] flex-col justify-end gap-5 border bg-panel p-6 sm:p-10">
            <h2 className="text-[28px] leading-tight font-semibold sm:text-[34px]">{sorted.length ? "Pick a note, or start one" : "Start a note"}</h2>
            <p className="max-w-[56ch] text-lg text-soft">Notes are saved in this browser. When a device is connected, you can both type in the same one.</p>
            <div><Button size="lg" onClick={() => setId(create())}><Plus />New note</Button></div>
          </div>
        )}
      </div>
    </div>
  );
}

const MARKS = [["Heading", "# "], ["Subheading", "## "], ["List", "- "], ["Numbered", "1. "], ["To do", "- [ ] "]] as const;

function Editor({ id, title }: { id: string; title: string }) {
  const [t] = useState(() => noteText(id)!);
  const area = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(() => t.toString());
  const [copied, setCopied] = useState(false);
  // Set while an input method, such as a phone keyboard, is still composing a word.
  const composing = useRef<{ from: string; at: number; pos: Y.RelativePosition } | null>(null);

  // The box is updated directly, not through React, so text and cursor always change in the same step.
  useEffect(() => {
    const el = area.current!;
    const doc = t.doc!;
    el.value = t.toString();
    setValue(el.value);
    let held: [Y.RelativePosition, Y.RelativePosition] | null = null;
    const before = () => { held = [stick(t, el.selectionStart), stick(t, el.selectionEnd)]; };
    const update = (_: Y.YTextEvent, tr: Y.Transaction) => {
      const next = t.toString();
      setValue(next);
      if (tr.origin !== "peer" || composing.current) return;
      const [s, e] = held!.map((p) => Y.createAbsolutePositionFromRelativePosition(p, doc)?.index ?? 0) as [number, number];
      const top = el.scrollTop;
      el.value = next;
      el.setSelectionRange(s, e);
      el.scrollTop = top;
    };
    doc.on("beforeTransaction", before);
    t.observe(update);
    return () => { doc.off("beforeTransaction", before); t.unobserve(update); };
  }, [t]);

  const compose = () => { const el = area.current!; composing.current = { from: el.value, at: el.selectionStart, pos: stick(t, el.selectionStart) }; };
  const composed = () => {
    const c = composing.current;
    const el = area.current!;
    composing.current = null;
    if (!c) return;
    // Work out what was typed against the text as it was then, and apply it where that spot is now.
    const now = t.toString();
    if (now === c.from) return applyEdit(t, el.value);
    const [a, cut, ins] = change(c.from, el.value);
    const start = Math.max(0, Math.min(now.length, (Y.createAbsolutePositionFromRelativePosition(c.pos, t.doc!)?.index ?? 0) + a - c.at));
    t.doc!.transact(() => { t.delete(start, Math.min(cut, now.length - start)); t.insert(start, ins); });
    el.value = t.toString();
    el.setSelectionRange(start + ins.length, start + ins.length);
  };

  const mark = (m: string) => {
    const el = area.current!;
    const caret = el.selectionStart;
    const at = el.value.lastIndexOf("\n", caret - 1) + 1;
    const line = el.value.slice(at);
    const old = /^(#{1,6} |- \[[ x]\] |- |\d+\. )?/.exec(line)![0];
    const next = old === m ? "" : m;
    applyEdit(t, el.value.slice(0, at) + next + line.slice(old.length));
    el.value = t.toString();
    el.focus();
    const to = Math.max(at, caret + next.length - old.length);
    el.setSelectionRange(to, to);
  };
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;

  return (
    <div>
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-1 border border-b-0 bg-raised p-1">
        {MARKS.map(([label, m]) => <button key={label} onClick={() => mark(m)} className="min-h-10 rounded-[5px] px-3 text-[15px] hover:bg-panel">{label}</button>)}
      </div>
      <textarea ref={area} aria-label="Note" defaultValue={value} maxLength={MAX_NOTE} onChange={(e) => { if (!composing.current) applyEdit(t, e.target.value); }} onCompositionStart={compose} onCompositionEnd={composed} placeholder="Write something…" data-testid="note" className="block min-h-[min(56vh,520px)] w-full resize-y rounded-none border border-line-strong bg-panel p-4 text-[17px] leading-relaxed text-ink placeholder:text-soft sm:p-6" />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-sm text-soft">{plural(words, "word")}</p>
        <div className="flex gap-2">
          <Button variant="quiet" disabled={!value} onClick={async () => { setCopied(await copyText(value)); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
          <Button variant="quiet" disabled={!value} onClick={() => saveFile(new Blob([value], { type: "text/markdown" }), `${safeName(title)}.md`)}><Download />Save file</Button>
        </div>
      </div>
    </div>
  );
}
