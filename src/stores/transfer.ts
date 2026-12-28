import { create } from "zustand";
import type { Peer } from "@/features/transfer/peer";
import type { FileInfo } from "@/features/transfer/protocol";
import { pathOf } from "@/hooks/use-file-drop";
import { INTRODUCER, STUN, STUN_HOST } from "@/config/introducer";
import { enterRoom, openRoom, type Lobby } from "@/lib/introducer";
import { decodeSignal } from "@/lib/signal";
import { formatBytes } from "@/utils/format";
import { noteLink } from "./notes";

/** "code" and "checking" only happen with six-digit codes. */
export type Phase = "idle" | "offering" | "answering" | "code" | "connecting" | "checking" | "connected" | "ended";
export interface TransferItem {
  id: string;
  batch: string;
  way: "in" | "out";
  name: string;
  size: number;
  done: number;
  state: "waiting" | "active" | "done" | "stopped";
  note?: string;
  blob?: Blob;
  saved?: boolean;
  startedAt?: number;
}
export interface Message { id: string; way: "in" | "out"; text: string }

export type ScreenQuality = "balanced" | "smooth" | "text";
const QUALITY = {
  balanced: { height: 1080, fps: 24, bitrate: 6e6, hint: "" },
  smooth: { height: 720, fps: 30, bitrate: 4e6, hint: "motion" },
  text: { height: 1080, fps: 15, bitrate: 5e6, hint: "text" },
} as const;

interface TransferState {
  phase: Phase;
  /** How this connection was started, so an ended one can be started again the same way. */
  via: "qr" | "code";
  /** This device's six digits. Empty while waiting for them, or once they stop working. */
  code: string;
  /** This device's owner said the words match. */
  confirmed: boolean;
  /** Outside services this visit has used, by name. */
  contacted: string[];
  link: string;
  error: string;
  peerName: string;
  phrase: string;
  outbox: File[];
  items: TransferItem[];
  messages: Message[];
  asking: { batch: string; files: FileInfo[] }[];
  autoAccept: boolean;
  /** File bytes this visit has sent to paired devices. */
  sentBytes: number;
  /** Where to go once connected, when a tool asked for the connection. */
  next: string | null;
  myScreen: MediaStream | null;
  theirScreen: MediaStream | null;
  shareScreen: (quality: ScreenQuality) => Promise<void>;
  stopScreen: () => void;
  queue: (files: File[]) => void;
  unqueue: (index: number) => void;
  host: () => Promise<void>;
  read: (code: string) => Promise<void>;
  showCode: () => Promise<void>;
  enterCode: (digits: string) => Promise<void>;
  confirmWords: () => void;
  rejectWords: () => void;
  sendFiles: (files: File[]) => void;
  sendText: (text: string) => void;
  respond: (batch: string, yes: boolean) => Promise<void>;
  cancel: (id: string) => void;
  markSaved: (id: string) => void;
  clearFinished: () => void;
  setAutoAccept: (v: boolean) => void;
  disconnect: () => void;
}

let peer: Peer | null = null;
let lobby: Lobby | null = null;
let attempt = 0;
let deadline: ReturnType<typeof setTimeout>;
export const session = crypto.randomUUID();

function deviceName(): string {
  const ua = navigator.userAgent;
  const device = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPad" : /Android/.test(ua) ? (/Mobile/.test(ua) ? "Android phone" : "Android tablet") : /Macintosh/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows PC" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux PC" : "Device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
  return browser ? `${device} (${browser})` : device;
}

/** Received files wait in private storage until saved. Folders left by closed tabs are removed. */
let tidied = false;
export async function tidyStorage() {
  if (tidied) return;
  tidied = true;
  try {
    void navigator.locks.request(`fluxdrop-${session}`, () => new Promise(() => {}));
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle("received", { create: true });
    for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) {
      if (name !== session) await navigator.locks.request(`fluxdrop-${name}`, { ifAvailable: true }, async (lock) => { if (lock) await dir.removeEntry(name, { recursive: true }); });
    }
  } catch { /* Storage is blocked here; files are kept in memory instead. */ }
}

/** Remembers that the file and code service was used, for the privacy page. */
export const noteContact = () => useTransfer.setState((s) => ({ contacted: [...new Set([...s.contacted, new URL(INTRODUCER).host])] }));
const linkFor = (code: string) => `${location.origin}/drop/#c=${code}`;

export const useTransfer = create<TransferState>((set, get) => {
  const patch = (id: string, p: Partial<TransferItem>) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
  const item = (id: string) => get().items.find((i) => i.id === id);

  async function fresh(stun?: string): Promise<{ p: Peer; n: number } | null> {
    const n = ++attempt;
    if (!stun) leaveLobby();
    peer?.discard();
    peer = null;
    clearTimeout(deadline);
    void tidyStorage();
    const { Peer: P } = await import("@/features/transfer/peer");
    if (n !== attempt) return null;
    const mine = () => peer === p;
    const p: Peer = new P({
      check(phrase) {
        if (!mine()) return;
        clearTimeout(deadline);
        set({ phase: "checking", phrase, confirmed: false, error: "", code: "" });
      },
      connected(phrase) {
        if (!mine()) return;
        clearTimeout(deadline);
        set({ phase: "connected", phrase, error: "", link: "" });
        noteLink.connect((id, data, full) => p.sendNote(id, data, full));
        const { outbox } = get();
        if (outbox.length) { set({ outbox: [] }); get().sendFiles(outbox); }
      },
      closed(reason) {
        if (!mine()) return;
        peer = null;
        noteLink.disconnect();
        endScreens();
        set((s) => ({
          phase: "ended", asking: [], autoAccept: false, code: "",
          error: reason === "bye" ? `${s.peerName} disconnected.` : "The connection was lost. This can happen when a phone locks or switches apps, or when Wi-Fi drops.",
          items: s.items.map((i) => (i.state === "waiting" || i.state === "active" ? { ...i, state: "stopped", note: "Connection ended" } : i)),
        }));
      },
      hello: (peerName) => { if (mine()) set({ peerName }); },
      text: (text) => { if (mine()) set((s) => ({ messages: [...s.messages, { id: crypto.randomUUID(), way: "in", text }] })); },
      offered(batch, files) {
        if (!mine()) return;
        set((s) => ({ asking: [...s.asking, { batch, files }] }));
        if (get().autoAccept) void get().respond(batch, true);
      },
      declined: (batch) => set((s) => ({ items: s.items.map((i) => (i.batch === batch ? { ...i, state: "stopped", note: "Declined" } : i)) })),
      progress(id, bytes) {
        const i = item(id);
        if (!i || i.state === "stopped" || i.state === "done") return;
        const done = Math.min(bytes, i.size);
        if (i.way === "out") set((s) => ({ sentBytes: s.sentBytes + Math.max(0, done - i.done) }));
        patch(id, { done, state: "active", startedAt: i.startedAt ?? performance.now() });
      },
      finished: (id, blob) => { const i = item(id); if (i) patch(id, { state: "done", done: i.size, blob }); },
      stopped: (id, reason, message) => { if (item(id)?.state !== "done") patch(id, { state: "stopped", note: message ?? (reason === "cancelled" ? "Cancelled" : "Failed") }); },
      note: (id, data, full) => { if (mine()) noteLink.receive(id, data, full); },
      screen: (theirScreen) => { if (mine()) set({ theirScreen }); },
    }, session, deviceName(), stun);
    peer = p;
    return { p, n };
  }

  const endScreens = () => { get().myScreen?.getTracks().forEach((t) => t.stop()); set({ myScreen: null, theirScreen: null }); };
  const leaveLobby = () => { lobby?.close(); lobby = null; };
  /** Swaps details through the introducer, then waits for the direct link to open. */
  async function meet(room: Lobby, first: boolean) {
    set({ phase: "connecting", error: "", link: "" });
    note(STUN_HOST);
    const f = await fresh(STUN);
    if (!f) return;
    try {
      if (first) {
        room.send(await f.p.offer());
        await f.p.accept(decodeSignal(await room.signal));
      } else room.send(await f.p.answer(decodeSignal(await room.signal)));
    } catch (e) {
      if (f.n !== attempt) return;
      peer?.discard(); peer = null;
      leaveLobby();
      set({ phase: "ended", code: "", error: e instanceof Error ? e.message : "The connection couldn't start." });
      return;
    }
    if (f.n !== attempt || get().phase !== "connecting") return;
    deadline = setTimeout(() => {
      if (f.n !== attempt || get().phase !== "connecting") return;
      peer?.discard(); peer = null;
      set({ phase: "ended", code: "", error: "The devices found each other but couldn't connect directly. One of their networks is blocking it. Put both on the same Wi-Fi or a phone's hotspot, or turn off any VPN." });
    }, 25_000);
  }
  const note = (name: string) => set((s) => ({ contacted: [...new Set([...s.contacted, name])] }));
  const fail = (e: unknown) => set({ phase: "idle", link: "", error: e instanceof Error ? e.message : "The connection couldn't start." });

  return {
    phase: "idle", via: "qr", code: "", confirmed: false, contacted: [], link: "", error: "", peerName: "Other device", phrase: "", outbox: [], items: [], messages: [], asking: [], autoAccept: false, sentBytes: 0, next: null, myScreen: null, theirScreen: null,
    queue: (files) => { if (get().phase === "connected") get().sendFiles(files); else set({ outbox: files }); },
    unqueue: (index) => set((s) => ({ outbox: s.outbox.filter((_, i) => i !== index) })),

    async host() {
      set({ phase: "offering", via: "qr", code: "", link: "", error: "" });
      try {
        const f = await fresh();
        if (!f) return;
        const code = await f.p.offer();
        if (f.n === attempt) set({ link: linkFor(code) });
      } catch (e) { fail(e); }
    },

    async read(input) {
      const signal = decodeSignal(input);
      if (signal.type === "answer") {
        if (!peer || get().phase !== "offering") throw new Error("That's a reply code. Scan it with the device that showed the first code.");
        await peer.accept(signal);
        const n = attempt;
        set({ phase: "connecting", error: "" });
        deadline = setTimeout(() => {
          if (n !== attempt || get().phase !== "connecting") return;
          peer?.discard();
          peer = null;
          set({ phase: "ended", error: "The devices couldn't reach each other. Check that both are on the same Wi-Fi, turn off any VPN, and avoid guest networks, which often keep devices apart." });
        }, 25_000);
        return;
      }
      const own = get().link;
      if (own && own.endsWith(/#c=([\w-]+)/.exec(input)?.[1] ?? input.trim())) throw new Error("That's this device's own code. Scan the one on the other device.");
      set({ phase: "answering", via: "qr", code: "", link: "", error: "" });
      try {
        const f = await fresh();
        if (!f) return;
        const code = await f.p.answer(signal);
        if (f.n === attempt && get().phase === "answering") set({ link: linkFor(code) });
      } catch (e) { fail(e); }
    },

    async showCode() {
      const n = ++attempt;
      peer?.discard(); peer = null;
      clearTimeout(deadline);
      leaveLobby();
      note(new URL(INTRODUCER).host);
      set({ phase: "code", via: "code", code: "", link: "", error: "" });
      const room = (lobby = openRoom((code) => { if (n === attempt) set({ code }); }));
      try { await room.joined; } catch (e) {
        if (n === attempt) set({ code: "", error: (e as Error).message });
        return;
      }
      if (n === attempt) await meet(room, true);
    },
    async enterCode(input) {
      const digits = input.replace(/\D/g, "");
      if (digits.length !== 6) throw new Error("A code has six digits.");
      if (digits === get().code) throw new Error("That's this device's own code. Type the one on the other device.");
      const n = attempt;
      note(new URL(INTRODUCER).host);
      const room = enterRoom(digits);
      await room.joined;
      // The person moved on, or someone used this device's own code first.
      if (n !== attempt || get().phase !== "code") return room.close();
      leaveLobby();
      lobby = room;
      await meet(room, false);
    },
    confirmWords() { set({ confirmed: true }); peer?.confirm(); },
    rejectWords() {
      get().disconnect();
      set({ phase: "ended", error: "Stopped, and nothing was shared. Someone else may have typed your code. Get a new one and try again." });
    },

    sendFiles(files) {
      if (!peer) return;
      // The other side accepts up to 2,000 files in one request.
      for (let at = 0; at < files.length; at += 2000) {
        const batch = crypto.randomUUID();
        const list = files.slice(at, at + 2000).map((file) => ({ id: crypto.randomUUID(), file, path: pathOf(file) }));
        set((s) => ({ items: [...list.map((f): TransferItem => ({ id: f.id, batch, way: "out", name: f.path, size: f.file.size, done: 0, state: "waiting", note: "Waiting for the other device to accept" })), ...s.items] }));
        peer.offerFiles(batch, list);
      }
    },
    sendText(text) {
      peer?.sendText(text);
      set((s) => ({ messages: [...s.messages, { id: crypto.randomUUID(), way: "out", text }] }));
    },
    async respond(batch, yes) {
      const ask = get().asking.find((a) => a.batch === batch);
      if (!ask) return;
      set((s) => ({ asking: s.asking.filter((a) => a.batch !== batch) }));
      const p = peer;
      const total = ask.files.reduce((n, f) => n + f.size, 0);
      if (yes) {
        const { quota = Infinity, usage = 0 } = (await navigator.storage?.estimate?.().catch(() => null)) ?? {};
        if (total > quota - usage) {
          p?.respond(batch, ask.files, false);
          set({ error: `Those files need ${formatBytes(total)}, but this browser only has ${formatBytes(Math.max(0, quota - usage))} free.` });
          return;
        }
        set((s) => ({ error: "", items: [...ask.files.map((f): TransferItem => ({ id: f.id, batch, way: "in", name: f.name, size: f.size, done: 0, state: "waiting" })), ...s.items] }));
      }
      if (peer === p) p?.respond(batch, ask.files, yes);
    },
    async shareScreen(quality) {
      const q = QUALITY[quality];
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { height: { max: q.height }, frameRate: { max: q.fps } }, audio: true });
      if (!peer) return stream.getTracks().forEach((t) => t.stop());
      get().myScreen?.getTracks().forEach((t) => t.stop());
      const video = stream.getVideoTracks()[0]!;
      video.contentHint = q.hint;
      // The browser has its own "Stop sharing" button.
      video.onended = () => { if (get().myScreen === stream) get().stopScreen(); };
      set({ myScreen: stream });
      await peer.shareScreen(stream, q.bitrate);
    },
    stopScreen() {
      peer?.stopScreen();
      get().myScreen?.getTracks().forEach((t) => t.stop());
      set({ myScreen: null });
    },
    cancel: (id) => peer?.cancel(id),
    markSaved: (id) => patch(id, { saved: true }),
    clearFinished: () => set((s) => ({ items: s.items.filter((i) => i.state === "waiting" || i.state === "active"), messages: [] })),
    setAutoAccept: (autoAccept) => { set({ autoAccept }); if (autoAccept) for (const a of get().asking) void get().respond(a.batch, true); },
    disconnect() {
      attempt++;
      clearTimeout(deadline);
      const p = peer;
      const was = get().phase;
      leaveLobby();
      peer = null;
      noteLink.disconnect();
      endScreens();
      if (was === "connected" || was === "checking") p?.close(); else p?.discard();
      set((s) => ({
        phase: was === "connected" ? "ended" : "idle", code: "", link: "", error: "", asking: [], autoAccept: false,
        items: s.items.map((i) => (i.state === "waiting" || i.state === "active" ? { ...i, state: "stopped", note: "Disconnected" } : i)),
      }));
    },
  };
});
