import { create } from "zustand";

export interface TrayFile {
  id: string;
  file: File;
}

interface TrayState {
  /** Files that follow you from the home page into a tool, and from one tool to the next. */
  files: TrayFile[];
  add: (files: Iterable<File>) => void;
  replace: (files: Iterable<File>) => void;
  remove: (id: string) => void;
  move: (from: number, to: number) => void;
  clear: () => void;
}

const wrap = (files: Iterable<File>) => Array.from(files, (file) => ({ id: crypto.randomUUID(), file }));

export const useTray = create<TrayState>((set) => ({
  files: [],
  add: (files) => set((s) => ({ files: [...s.files, ...wrap(files)] })),
  replace: (files) => set({ files: wrap(files) }),
  remove: (id) => set((s) => ({ files: s.files.filter((f) => f.id !== id) })),
  move: (from, to) =>
    set((s) => {
      if (to < 0 || to >= s.files.length) return s;
      const files = [...s.files];
      const [item] = files.splice(from, 1);
      files.splice(to, 0, item!);
      return { files };
    }),
  clear: () => set({ files: [] }),
}));
