import { create } from "zustand";
import { pathOf } from "@/hooks/use-file-drop";
import { type Found, find, needsPassword, type Opened, openShare, remove, type Ticket, upload } from "@/lib/cloud";
import { collect } from "@/lib/collect";
import { noteContact, session, tidyStorage, useTransfer } from "./transfer";

/** Sharing by code. Kept outside the page so moving to another tool doesn't stop it. */
interface ShareState {
  sending: { progress: number } | null;
  ticket: (Ticket & { count: number; locked: boolean }) | null;
  sendError: string;
  found: Found | null;
  opened: Opened | null;
  receiving: { progress: number } | null;
  blobs: Blob[] | null;
  receiveError: string;
  busy: boolean;
  send: (files: File[], text: string, password: string) => Promise<void>;
  stop: () => void;
  removeNow: () => Promise<void>;
  another: () => void;
  look: (code: string) => Promise<void>;
  unlock: (password: string) => Promise<void>;
  fetchFiles: () => Promise<void>;
  leave: () => void;
}

let up: AbortController | null = null;
let down: AbortController | null = null;
const words = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const clear = { found: null, opened: null, receiving: null, blobs: null, receiveError: "", busy: false };

export const useShare = create<ShareState>((set, get) => ({
  sending: null, ticket: null, sendError: "", ...clear,

  async send(files, text, password) {
    if (get().sending) return;
    noteContact();
    const mine = (up = new AbortController());
    set({ sending: { progress: 0 }, sendError: "", ticket: null });
    const list = files.map((file) => ({ file, name: pathOf(file) }) as { file: File; name: string; text?: boolean });
    if (text.trim()) list.push({ file: new File([text], "message.txt", { type: "text/plain" }), name: "message.txt", text: true });
    try {
      const ticket = await upload(list, password, (progress) => { if (up === mine) set({ sending: { progress } }); }, mine.signal);
      if (up !== mine) return void remove(ticket).catch(() => {});
      set({ sending: null, ticket: { ...ticket, count: list.length, locked: !!password } });
      useTransfer.setState({ outbox: [] });
    } catch (e) { if (up === mine) set({ sending: null, sendError: mine.signal.aborted ? "" : words(e) }); }
  },
  stop() { up?.abort(); down?.abort(); },
  async removeNow() {
    const { ticket } = get();
    if (!ticket) return;
    try { await remove(ticket); set({ ticket: null, sendError: "" }); } catch (e) { set({ sendError: words(e) }); }
  },
  another() { set({ ticket: null, sendError: "" }); },

  async look(code) {
    noteContact();
    down?.abort(); down = null;
    set({ ...clear, busy: true });
    try {
      const found = await find(code);
      set({ found, opened: needsPassword(found) ? null : await openShare(found) });
    } catch (e) { set({ found: null, receiveError: words(e) }); } finally { set({ busy: false }); }
  },
  async unlock(password) {
    const { found } = get();
    if (!found) return;
    set({ busy: true, receiveError: "" });
    try { set({ opened: await openShare(found, password) }); } catch (e) { set({ receiveError: words(e) }); } finally { set({ busy: false }); }
  },
  async fetchFiles() {
    const { found, opened, receiving } = get();
    if (!found || !opened || receiving) return;
    const mine = (down = new AbortController());
    set({ receiving: { progress: 0 }, receiveError: "" });
    try {
      await tidyStorage();
      const { quota = Infinity, usage = 0 } = (await navigator.storage?.estimate?.().catch(() => null)) ?? {};
      if (opened.size > quota - usage) throw new Error("This browser doesn't have enough free space for these files.");
      const blobs = await collect(found, opened, session, (progress) => { if (down === mine) set({ receiving: { progress } }); }, mine.signal);
      if (down === mine) set({ blobs, receiving: null });
    } catch (e) { if (down === mine) set({ receiving: null, receiveError: mine.signal.aborted ? "" : words(e) }); }
  },
  leave() { down?.abort(); down = null; set(clear); },
}));
