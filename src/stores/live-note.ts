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
  name: string;
  setName: (v: string) => void;
  open: (id: string) => void;
  join: (code: string) => void;
  resume: (id: string) => void;
  /** Stops for now, such as when the page closes. The note can be resumed. */
  pause: () => void;
  leave: () => void;
  end: () => void;
}

const NAME = "fluxdrop-name";
let link: NoteLink | null = null;
let unwatch = () => {};
const stored = () => { try { return localStorage.getItem(NAME) ?? ""; } catch { return ""; } };

export const useLiveNote = create<LiveNote>((set, get) => {
  const halt = () => { link?.close(); link = null; unwatch(); unwatch = () => {}; };
  const start = (id: string, where: Parameters<typeof linkNote>[2], fresh = false) => {
    halt();
    noteContact();
    const who = notePresence(id);
    who.setLocalStateField("user", { name: cleanName(get().name || stored()), color: colourFor(who.clientID) });
    const count = () => set({ people: [...who.states].filter(([, s]) => s.user).map(([k, s]) => ({ ...s.user!, id: k, me: k === who.clientID })).sort((a, b) => Number(b.me) - Number(a.me) || a.id - b.id) });
    who.on("change", count);
    unwatch = () => who.off("change", count);
    count();
    let inside = false;
    set({ id, status: "joining", error: "", name: get().name || stored() });
    link = linkNote(noteDoc(id)!, who, where, {
      room: (r) => { const old = useNotes.getState().list.find((n) => n.id === id)?.room; useNotes.getState().setRoom(id, { ...r, ...((r.token ?? old?.token) && { token: r.token ?? old?.token }) }); },
      status: (status) => { if (status === "live") inside = true; set({ status }); },
      end: (_, error) => {
        halt();
        if (fresh && !inside) useNotes.getState().remove(id); else useNotes.getState().setRoom(id);
        set({ id: null, status: "off", people: [], error });
      },
    });
  };
  const off = () => { halt(); set({ id: null, status: "off", people: [] }); };
  return {
    id: null, status: "off", people: [], error: "", name: "",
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
    pause: off,
    leave() { const { id } = get(); off(); if (id) useNotes.getState().setRoom(id); },
    end() { const { id } = get(); const token = useNotes.getState().list.find((n) => n.id === id)?.room?.token; if (token) link?.end(token); },
  };
});
