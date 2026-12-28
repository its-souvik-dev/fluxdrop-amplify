import * as Y from "yjs";
import { create } from "zustand";
import { decodeBytes, encodeBytes } from "@/lib/base64";
import type { RoomKey } from "@/lib/note-link";
import { Awareness } from "@/lib/presence";

/** Notes are saved on this device. Edits use Yjs, so two people can type at once without losing words. */
const KEY = "fluxdrop-notes";
/** Most characters accepted from another device at once. */
const MAX_DATA = 2_000_000;
const MAX_NOTES = 100;

export interface NoteInfo { id: string; title: string; updated: number; /** Set while the note is shared by code. */ room?: RoomKey }
interface NotesState { list: NoteInfo[]; live: string | null; error: string; load: () => void; create: (id?: string) => string; remove: (id: string) => void; setRoom: (id: string, room?: RoomKey) => void; share: (id: string) => void; unshare: () => void }

const docs = new Map<string, Y.Doc>();
const people = new Map<string, Awareness>();
let post: ((id: string, data: string, full: boolean) => void) | null = null;
let loaded = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export const titleOf = (text: string) => text.split("\n").find((l) => l.trim())?.replace(/^[#\-*\s\d.]+/, "").trim().slice(0, 60) || "Untitled note";
export const noteDoc = (id: string) => docs.get(id);
export const noteBody = (doc: Y.Doc) => doc.getXmlFragment("body");
/** Notes from before the formatting tools were plain Markdown, kept here until they're next opened. */
export const oldText = (doc: Y.Doc) => doc.getText("t");
export function notePresence(id: string) {
  if (!people.has(id)) people.set(id, new Awareness(docs.get(id)!));
  return people.get(id)!;
}
type Part = Y.XmlElement | Y.XmlText | Y.XmlFragment;
function plain(n: Part): string {
  if (n instanceof Y.XmlText) return (n.toDelta() as { insert?: unknown }[]).map((d) => (typeof d.insert === "string" ? d.insert : "")).join("");
  const kids = n.toArray() as Part[];
  return kids.map(plain).join(kids.some((k) => !(k instanceof Y.XmlText)) ? "\n" : "");
}
const textOf = (doc: Y.Doc) => plain(noteBody(doc)) || oldText(doc).toString();

/** A note with nothing in it that isn't shared with anyone. */
export const blankNote = () => { const { list, live } = useNotes.getState(); return list.find((n) => !n.room && n.id !== live && noteBody(docs.get(n.id)!).length <= 1 && !textOf(docs.get(n.id)!).trim())?.id; };

export const useNotes = create<NotesState>((set, get) => {
  const write = () => {
    clearTimeout(timer);
    timer = undefined;
    try {
      localStorage.setItem(KEY, JSON.stringify(get().list.map((n) => ({ id: n.id, updated: n.updated, room: n.room, data: encodeBytes(Y.encodeStateAsUpdate(docs.get(n.id)!)) }))));
      if (get().error) set({ error: "" });
    } catch { set({ error: "This browser's storage is full or blocked, so changes aren't being saved. Download the note to keep it." }); }
  };
  const save = () => { clearTimeout(timer); timer = setTimeout(write, 400); };
  // Closing the page straight after typing must not lose the last words.
  if (typeof window !== "undefined") addEventListener("pagehide", () => { if (timer) write(); });
  const open = (id: string, updated: number, data?: Uint8Array, room?: RoomKey): NoteInfo => {
    const doc = new Y.Doc();
    if (data) Y.applyUpdate(doc, data, "load");
    docs.set(id, doc);
    doc.on("update", (u: Uint8Array, origin: unknown) => {
      if (origin !== "peer" && get().live === id) post?.(id, encodeBytes(u), false);
      set((s) => ({ list: s.list.map((n) => (n.id === id ? { ...n, title: titleOf(textOf(doc)), updated: Date.now() } : n)) }));
      save();
    });
    return { id, updated, room, title: titleOf(textOf(doc)) };
  };
  return {
    list: [], live: null, error: "",
    load() {
      if (loaded) return;
      loaded = true;
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]") as { id: string; updated: number; data: string; room?: RoomKey }[];
        const list: NoteInfo[] = [];
        for (const n of saved) { try { list.push(open(n.id, n.updated, decodeBytes(n.data), n.room)); } catch { /* Skip a damaged note, keep the rest. */ } }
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
      people.delete(id);
      set((s) => ({ list: s.list.filter((n) => n.id !== id), live: s.live === id ? null : s.live }));
      save();
    },
    setRoom(id, room) {
      set((s) => ({ list: s.list.map((n) => (n.id === id ? { ...n, room } : n)) }));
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
      if (data.length > MAX_DATA) return;
      const doc = new Y.Doc();
      try { Y.applyUpdate(doc, decodeBytes(data)); } catch { return; }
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
