import { create } from "zustand";
import { linkNote, type NoteLink } from "@/lib/note-link";
import { cleanName, colourFor, type Person } from "@/lib/presence";
import { noteDoc, notePresence, useNotes } from "./notes";
import { noteContact } from "./transfer";

/** The one note that is open with other people through a six-digit code. */
interface LiveNote {
  id: string | null;
  status: "off" | "joining" | "live" | "waiting";
  people: (Person & { id: number; me: boolean })[];
  error: string;
  /** Sync was pressed and is still working, or has just finished. */
  syncing: "no" | "yes" | "done";
  name: string;
  setName: (v: string) => void;
  open: (id: string) => void;
  join: (code: string) => void;
  resume: (id: string) => void;
  /** The one button: makes a note live, or brings a live one up to date now. */
  sync: (id: string) => void;
  /** Stops for now, such as when the page closes. The note can be resumed. */
  pause: () => void;
  leave: () => void;
  end: () => void;
}

const NAME = "fluxdrop-name";
let link: NoteLink | null = null;
let unwatch = () => {};
let settled: ReturnType<typeof setTimeout> | undefined;
const stored = () => { try { return localStorage.getItem(NAME) ?? ""; } catch { return ""; } };

export const useLiveNote = create<LiveNote>((set, get) => {
  const halt = () => { link?.close(); link = null; unwatch(); unwatch = () => {}; };
  const start = (id: string, where: Parameters<typeof linkNote>[2], fresh = false) => {
    halt();
    noteContact();
    const who = notePresence(id);
    who.setLocalStateField("user", { name: cleanName(get().name || stored()), color: colourFor(who.clientID) });
    const count = () => set({ people: [...who.states].filter(([, s]) => s.user).map(([k, s]) => ({ ...s.user!, id: k, me: k === who.clientID })).sort((a, b) => Number(b.me) - Number(a.me) || a.id - b.id) });
    // The editor announces itself while it's being drawn, so the list is updated just after.
    let watching = true, due = false;
    const soon = () => { if (due) return; due = true; queueMicrotask(() => { due = false; if (watching) count(); }); };
    who.on("change", soon);
    unwatch = () => { watching = false; who.off("change", soon); };
    count();
    let inside = false;
    set({ id, status: "joining", error: "", name: get().name || stored() });
    link = linkNote(noteDoc(id)!, who, where, {
      room: (r) => { const old = useNotes.getState().list.find((n) => n.id === id)?.room; useNotes.getState().setRoom(id, { ...r, ...((r.token ?? old?.token) && { token: r.token ?? old?.token }) }); },
      status: (status) => { if (status === "live") inside = true; set({ status }); if (status === "live" && get().syncing === "yes") { set({ syncing: "done" }); clearTimeout(settled); settled = setTimeout(() => set({ syncing: "no" }), 2000); } },
      end: (_, error) => {
        halt();
        if (fresh && !inside) useNotes.getState().remove(id); else useNotes.getState().setRoom(id);
        set({ id: null, status: "off", people: [], error, syncing: "no" });
      },
    });
  };
  const off = () => { halt(); set({ id: null, status: "off", people: [], syncing: "no" }); };
  return {
    id: null, status: "off", people: [], error: "", name: "", syncing: "no",
    setName(v) {
      set({ name: v });
      try { localStorage.setItem(NAME, v); } catch { /* Used for this visit only. */ }
      const { id } = get();
      if (id) { const who = notePresence(id); who.setLocalStateField("user", { name: cleanName(v), color: colourFor(who.clientID) }); }
    },
    open: (id) => start(id, "new"),
    join(code) {
      const known = useNotes.getState().list.find((n) => n.room?.code === code);
      if (known) return start(known.id, known.room!);
      start(useNotes.getState().create(), { code }, true);
    },
    resume(id) { const room = useNotes.getState().list.find((n) => n.id === id)?.room; if (room && get().id !== id) start(id, room); },
    sync(id) {
      if (get().id !== id) { if (useNotes.getState().list.find((n) => n.id === id)?.room) get().resume(id); else get().open(id); } else { set({ syncing: "yes" }); link?.sync(); }
    },
    pause: off,
    leave() { const { id } = get(); off(); if (id) useNotes.getState().setRoom(id); },
    end() { const { id } = get(); const token = useNotes.getState().list.find((n) => n.id === id)?.room?.token; if (token) link?.end(token); },
  };
});
