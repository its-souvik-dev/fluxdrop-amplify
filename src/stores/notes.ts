import * as Y from "yjs";
import { create } from "zustand";
import { decodeBytes, encodeBytes } from "@/lib/base64";

/** Notes are saved on this device. Edits use Yjs, so two people can type at once without losing words. */
const KEY = "fluxdrop-notes";
export const MAX_NOTE = 200_000;
const MAX_NOTES = 100;

export interface NoteInfo { id: string; title: string; updated: number }
interface NotesState { list: NoteInfo[]; live: string | null; error: string; load: () => void; create: (id?: string) => string; remove: (id: string) => void; share: (id: string) => void; unshare: () => void }

const docs = new Map<string, Y.Doc>();
let post: ((id: string, data: string, full: boolean) => void) | null = null;
let loaded = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export const titleOf = (text: string) => text.split("\n").find((l) => l.trim())?.replace(/^[#\-*\s\d.]+/, "").trim().slice(0, 60) || "Untitled note";
export const noteText = (id: string) => docs.get(id)?.getText("t");

export const useNotes = create<NotesState>((set, get) => {
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(get().list.map((n) => ({ id: n.id, updated: n.updated, data: encodeBytes(Y.encodeStateAsUpdate(docs.get(n.id)!)) }))));
        if (get().error) set({ error: "" });
      } catch { set({ error: "This browser's storage is full or blocked, so changes aren't being saved. Download the note to keep it." }); }
    }, 400);
  };
  const open = (id: string, updated: number, data?: Uint8Array) => {
    const doc = new Y.Doc();
    if (data) Y.applyUpdate(doc, data, "load");
    docs.set(id, doc);
    doc.on("update", (u: Uint8Array, origin: unknown) => {
      if (origin !== "peer" && get().live === id) post?.(id, encodeBytes(u), false);
      set((s) => ({ list: s.list.map((n) => (n.id === id ? { ...n, title: titleOf(doc.getText("t").toString()), updated: Date.now() } : n)) }));
      save();
    });
    return { id, updated, title: titleOf(doc.getText("t").toString()) };
  };
  return {
    list: [], live: null, error: "",
    load() {
      if (loaded) return;
      loaded = true;
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]") as { id: string; updated: number; data: string }[];
        const list: NoteInfo[] = [];
        for (const n of saved) { try { list.push(open(n.id, n.updated, decodeBytes(n.data))); } catch { /* Skip a damaged note, keep the rest. */ } }
        set((s) => ({ list: [...s.list, ...list.filter((n) => !s.list.some((x) => x.id === n.id))] }));
      } catch { /* Nothing saved, or storage is blocked. */ }
    },
    create(id = crypto.randomUUID()) {
      const n = open(id, Date.now());
      set((s) => ({ list: [n, ...s.list] }));
      return id;
    },
    remove(id) {
      docs.get(id)?.destroy();
      docs.delete(id);
      set((s) => ({ list: s.list.filter((n) => n.id !== id), live: s.live === id ? null : s.live }));
      save();
    },
    share(id) {
      set({ live: id });
      post?.(id, encodeBytes(Y.encodeStateAsUpdate(docs.get(id)!)), true);
    },
    unshare: () => set({ live: null }),
  };
});

/** Called by the connection. Anything malformed or oversized from the other device is ignored. */
export const noteLink = {
  connect: (send: typeof post) => { post = send; },
  disconnect: () => { post = null; useNotes.setState({ live: null }); },
  receive(id: string, data: string, full: boolean) {
    const s = useNotes.getState();
    s.load();
    if (!docs.has(id)) {
      if (!full || useNotes.getState().list.length >= MAX_NOTES) return;
      const doc = new Y.Doc();
      try { Y.applyUpdate(doc, decodeBytes(data)); } catch { return; }
      if (doc.getText("t").length > MAX_NOTE) return;
      doc.destroy();
      s.create(id);
    }
    const doc = docs.get(id)!;
    if (full && useNotes.getState().live !== id) {
      useNotes.setState({ live: id });
      // Answer with this side's version, so edits made apart are joined too.
      post?.(id, encodeBytes(Y.encodeStateAsUpdate(doc)), true);
    } else if (useNotes.getState().live !== id) return;
    try { Y.applyUpdate(doc, decodeBytes(data), "peer"); } catch { /* Ignored. */ }
  },
};
