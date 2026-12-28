"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNotes } from "@/stores/notes";
import { useTransfer } from "@/stores/transfer";
import { plural } from "@/utils/format";

/** Says what the other device is waiting for when you're on a different page. */
export function LiveBar() {
  const path = usePathname();
  const { phase, asking, theirScreen, peerName, items } = useTransfer();
  const live = useNotes((s) => s.live);
  if (phase !== "connected") return null;
  const n = asking.reduce((t, a) => t + a.files.length, 0);
  const active = items.filter((i) => i.state === "active").length;
  const say = n && !path.startsWith("/drop") ? { href: "/drop/", text: `${peerName} wants to send ${plural(n, "file")}`, go: "Review" }
    : theirScreen && !path.startsWith("/tools/screen-share") ? { href: "/tools/screen-share/", text: `${peerName} is sharing a screen`, go: "Watch" }
    : live && !path.startsWith("/tools/notepad") ? { href: "/tools/notepad/", text: `You’re sharing a note with ${peerName}`, go: "Open" }
    : active && !path.startsWith("/drop") ? { href: "/drop/", text: `Moving ${plural(active, "file")}`, go: "Show" } : null;
  if (!say) return null;
  return (
    <div role="status" className="on-lime bg-lime text-on-lime">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6">
        <span className="py-2.5 font-medium">{say.text}</span>
        <Link href={say.href} className="flex min-h-11 items-center font-medium underline underline-offset-4">{say.go}</Link>
      </div>
    </div>
  );
}
