"use client";
import { useMemo, useState } from "react";
import { kindOf, type FileKind } from "@/config/tools";
import { usePageDrop } from "@/hooks/use-file-drop";
import { useTray } from "@/stores/tray";
import { plural } from "@/utils/format";

/** Files in the tray that this tool can use, plus page-wide drop and paste. */
export function useToolFiles(kinds: FileKind[] | "any") {
  const tray = useTray();
  const [skipped, setSkipped] = useState(0);
  const ok = (f: File) => kinds === "any" || kinds.includes(kindOf(f));
  const files = useMemo(() => tray.files.filter((f) => ok(f.file)), [tray.files]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (list: Iterable<File>) => {
    const all = Array.from(list);
    const good = all.filter(ok);
    setSkipped(all.length - good.length);
    if (good.length) tray.add(good);
  };
  const over = usePageDrop(add);
  return { files, add, over, remove: tray.remove, clear: tray.clear, move: (id: string, by: number) => {
    // Step over files this tool doesn't show, so one press always moves one visible place.
    const target = files[files.findIndex((f) => f.id === id) + by];
    if (target) tray.move(tray.files.findIndex((f) => f.id === id), tray.files.findIndex((f) => f.id === target.id));
  }, skippedNote: skipped ? `${plural(skipped, "file")} skipped because this tool can't use ${skipped === 1 ? "it" : "them"}.` : "" };
}
export type ToolFiles = ReturnType<typeof useToolFiles>;
