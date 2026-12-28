"use client";
import { Check, Copy, Ellipsis, Pencil, RefreshCw, UserPlus } from "lucide-react";
import { DropdownMenu, Popover } from "radix-ui";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/controls";
import { Qr } from "@/components/ui/qr";
import { copyText } from "@/lib/download";
import { useLiveNote } from "@/stores/live-note";

const POP = "z-50 rounded-[8px] border border-line-strong bg-panel text-ink shadow-lg";
const ITEM = "flex min-h-11 cursor-pointer items-center rounded-[4px] px-3 outline-none data-[highlighted]:bg-raised";
const SHOWN = 5;

/** The top edge of a note that's open with other people: its code, who's here, and how to invite more. */
export function LiveNoteBar({ id, owner, code, copy }: { id: string; owner: boolean; code?: string; copy: ReactNode }) {
  const { status, people, name, setName, leave, end, sync, syncing } = useLiveNote();
  const [ending, setEnding] = useState(false);
  return (
    <section aria-label="Live note" className="border-b border-line-strong">
      <div className="flex flex-wrap items-stretch justify-between">
        <div className="on-lime flex min-h-14 items-center gap-3 bg-lime px-4 text-on-lime max-sm:grow">
          <span role="status" className="text-[15px] font-medium" data-testid="note-status" data-status={status}>{status === "live" ? <span className="max-[400px]:sr-only">Live</span> : status === "waiting" ? "Reconnecting…" : "Getting a code…"}</span>
          {code && <span className="font-mono text-xl font-medium" data-testid="note-code" data-code={code}><span className="sr-only">Code {code.split("").join(" ")}</span><span aria-hidden="true">{code.slice(0, 3)} {code.slice(3)}</span></span>}
        </div>
        <ul aria-label="People here" className="flex min-w-0 grow flex-wrap items-center gap-x-4 px-4 max-sm:order-last max-sm:w-full max-sm:border-t" data-testid="people">
          {people.slice(0, SHOWN).map((p) => (
            <li key={p.id} className="flex min-h-11 items-center gap-2 text-[15px]">
              <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: p.color }} />
              {p.me ? (
                <Popover.Root>
                  <Popover.Trigger aria-label={`Change name, ${p.name}`} className="flex min-h-11 items-center gap-1.5 underline-offset-4 hover:underline">{p.name} (you)<Pencil className="size-3.5 text-soft" aria-hidden="true" /></Popover.Trigger>
                  <Popover.Portal><Popover.Content align="start" sideOffset={4} aria-label="Your name" className={`${POP} w-64 p-4`}>
                    <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
                      <Input label="Your name" value={name} maxLength={24} placeholder="Guest" autoComplete="off" onChange={(e) => setName(e.target.value)} />
                      <Popover.Close asChild><Button type="submit">Done</Button></Popover.Close>
                    </form>
                  </Popover.Content></Popover.Portal>
                </Popover.Root>
              ) : p.name}
            </li>
          ))}
          {people.length > SHOWN && <li className="text-[15px] text-soft">and {people.length - SHOWN} more</li>}
        </ul>
        <div className="flex items-center gap-1 px-1.5">
          {copy}
          {code && <SyncButton label={syncing === "yes" ? "Syncing" : syncing === "done" ? "Synced" : "Sync"} variant="ghost" disabled={syncing === "yes"} onClick={() => sync(id)} />}
          {code && <Invite code={code} />}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild><Button variant="ghost" size="icon" aria-label="More for this note" title="More"><Ellipsis /></Button></DropdownMenu.Trigger>
            <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={6} className={`${POP} min-w-52 p-1`}>
              <DropdownMenu.Item onSelect={leave} className={ITEM}>Leave this note</DropdownMenu.Item>
              {owner && <DropdownMenu.Item onSelect={() => setEnding(true)} className={`${ITEM} text-danger`}>End for everyone</DropdownMenu.Item>}
            </DropdownMenu.Content></DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
      {ending && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2">
          <span className="text-[15px]">End it for everyone? Each person keeps a copy.</span>
          <span className="flex gap-2"><Button variant="outline" className="border-danger text-danger" disabled={status !== "live"} onClick={end}>End note</Button><Button variant="ghost" onClick={() => setEnding(false)}>Cancel</Button></span>
        </div>
      )}
    </section>
  );
}

export const SyncButton = ({ label = "Sync", ...props }: ComponentProps<typeof Button> & { label?: "Sync" | "Syncing" | "Synced" }) => (
  <Button size="icon" aria-label={label} title={label} {...props}>{label === "Synced" ? <Check /> : <RefreshCw className={label === "Syncing" ? "animate-spin" : undefined} />}</Button>
);

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState("");
  const link = `${location.origin}/tools/notepad/#note=${code}`;
  const copy = async (what: string, v: string) => { if (await copyText(v)) { setCopied(what); setTimeout(() => setCopied(""), 1500); } };
  return (
    <Popover.Root>
      <Popover.Trigger asChild><Button size="icon" aria-label="Invite" title="Invite"><UserPlus /></Button></Popover.Trigger>
      <Popover.Portal><Popover.Content align="end" sideOffset={8} collisionPadding={12} aria-label="Invite people" className={`${POP} max-h-(--radix-popover-content-available-height) w-[300px] overflow-y-auto p-5`}>
        <p className="text-[15px] text-soft">They open Notepad and type</p>
        <p className="font-mono text-[40px] leading-tight font-medium tracking-tight">{code.slice(0, 3)} {code.slice(3)}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button className="px-2" onClick={() => void copy("link", link)}>{copied === "link" ? <Check /> : <Copy />}{copied === "link" ? "Copied" : "Copy link"}</Button>
          <Button className="px-2" variant="outline" onClick={() => void copy("code", code)}>{copied === "code" ? <Check /> : <Copy />}{copied === "code" ? "Copied" : "Copy code"}</Button>
        </div>
        <p className="mt-5 mb-2 text-[15px] text-soft">Or scan this with a phone</p>
        <Qr text={link} label="Link to join this note" className="w-full" />
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}
