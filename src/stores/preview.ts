import { create } from "zustand";

export interface PreviewFile {
  name: string;
  blob: Blob;
  /** Offered in the viewer when set. Leave it out for files that are already this person's own. */
  save?: () => void;
}
interface PreviewState { files: PreviewFile[]; index: number; open: (files: PreviewFile[], index?: number) => void; go: (index: number) => void; close: () => void }

export const usePreview = create<PreviewState>((set) => ({
  files: [], index: 0,
  open: (files, index = 0) => { if (files.length) set({ files, index }); },
  go: (index) => set((s) => ({ index: Math.min(Math.max(index, 0), s.files.length - 1) })),
  close: () => set({ files: [], index: 0 }),
}));
