"use client";
import { useEffect, useRef, useState } from "react";

/** Accepts files dropped or pasted anywhere on the page. */
export function usePageDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const cb = useRef(onFiles);
  useEffect(() => { cb.current = onFiles; });

  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setOver(true); } };
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setOver(false); } };
    const move = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = async (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      const files = await readDrop(e.dataTransfer!);
      if (files.length) cb.current(files);
    };
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) { e.preventDefault(); cb.current(files); }
    };
    addEventListener("dragenter", enter); addEventListener("dragleave", leave);
    addEventListener("dragover", move); addEventListener("drop", drop); addEventListener("paste", paste);
    return () => {
      removeEventListener("dragenter", enter); removeEventListener("dragleave", leave);
      removeEventListener("dragover", move); removeEventListener("drop", drop); removeEventListener("paste", paste);
    };
  }, []);
  return over;
}

/** Path inside a dropped or chosen folder, kept so folders survive a transfer or a ZIP. */
const paths = new WeakMap<File, string>();
export const pathOf = (f: File) => paths.get(f) || f.webkitRelativePath || f.name;

async function readDrop(dt: DataTransfer): Promise<File[]> {
  const entries = Array.from(dt.items).map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (!entries.some((e) => e.isDirectory)) return Array.from(dt.files);
  const out: File[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no));
      if (file.name === ".DS_Store") return;
      paths.set(file, entry.fullPath.replace(/^\//, ""));
      out.push(file);
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) return;
      for (const e of batch) await walk(e);
    }
  };
  for (const e of entries) await walk(e);
  return out;
}
