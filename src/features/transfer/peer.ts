import { WORDS } from "@/constants/words";
import { decodeSignal, encodeSignal, fromSdp, MAX_MESSAGE, toSdp, type Signal } from "@/lib/signal";
import { saveWorker } from "@/workers/create";
import { type Control, FrameReader, toFrames, type FileInfo } from "./protocol";

const WINDOW = 8 * 1024 * 1024;
const BUFFER = 1024 * 1024;
const BLOCK = MAX_MESSAGE * 16;
const ACK_EVERY = 512 * 1024;

export interface PeerEvents {
  /** Matching words are ready. With a six-digit code, a person has to confirm them before anything else. */
  check(phrase: string): void;
  connected(phrase: string): void;
  closed(reason: "lost" | "bye"): void;
  hello(name: string): void;
  text(text: string): void;
  offered(batch: string, files: FileInfo[]): void;
  declined(batch: string): void;
  progress(id: string, bytes: number): void;
  finished(id: string, blob?: Blob): void;
  stopped(id: string, reason: "cancelled" | "failed", message?: string): void;
  note(id: string, data: string, full: boolean): void;
  /** The other device's screen, or null when it stops sharing. */
  screen(stream: MediaStream | null): void;
}

const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest("SHA-256", b));

/** One direct link between two browsers. Without `stun`, no server of any kind is configured. */
export class Peer {
  private pc: RTCPeerConnection;
  private dc: RTCDataChannel;
  private frames = new FrameReader();
  private closed = false;
  private local?: Signal;
  private open = false;

  private outgoing = new Map<string, { file: File; id: string }[]>();
  private sendQueue: { file: File; id: string }[] = [];
  private sending: { id: string; acked: number; stop: boolean } | null = null;
  private wake: (() => void) | null = null;

  private expected = new Map<string, FileInfo>();
  private accepted = new Set<string>();
  private receiving: { info: FileInfo; got: number; acked: number } | null = null;
  private saver?: Worker;

  private senders: RTCRtpSender[] = [];
  private makingOffer = false;
  private host = false;

  private nonce = toHex(crypto.getRandomValues(new Uint8Array(32)));
  private promised = "";
  private phrase = "";
  private confirmed = false;
  private theyConfirmed = false;
  /** Until both sides agree the link is genuine, nothing but the handshake is listened to. */
  private live = false;

  constructor(private on: PeerEvents, private dir: string, private name: string, private stun?: string) {
    this.pc = new RTCPeerConnection({ iceServers: stun ? [{ urls: stun }] : [] });
    // Agreed in advance, so neither side has to announce the channel.
    this.dc = this.pc.createDataChannel("fluxdrop", { negotiated: true, id: 0, ordered: true });
    this.dc.binaryType = "arraybuffer";
    this.dc.bufferedAmountLowThreshold = BUFFER / 4;
    this.dc.onbufferedamountlow = () => this.poke();
    this.dc.onopen = () => void this.opened();
    this.dc.onclose = () => this.finish("lost");
    this.dc.onmessage = (e) => (typeof e.data === "string" ? this.control(e.data) : this.chunk(e.data as ArrayBuffer));
    // Adding a screen changes the connection. The new terms travel over the link that is already open.
    this.pc.onnegotiationneeded = () => { if (this.open) void this.renegotiate(); };
    this.pc.ontrack = (e) => { if (e.track.kind === "video") this.on.screen(e.streams[0] ?? new MediaStream([e.track])); };
    this.pc.onconnectionstatechange = () => { if (this.open && this.pc.connectionState === "failed") this.finish("lost"); };
  }

  async offer(): Promise<string> {
    this.host = true;
    await this.pc.setLocalDescription(await this.pc.createOffer());
    return this.describe("offer");
  }

  async answer(offer: Signal): Promise<string> {
    await this.pc.setRemoteDescription({ type: "offer", sdp: toSdp(offer) });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    return this.describe("answer", offer.fingerprint.slice(0, 2));
  }

  async accept(answer: Signal) {
    const mine = this.local!.fingerprint;
    if (answer.replyTo?.[0] !== mine[0] || answer.replyTo?.[1] !== mine[1]) throw new Error("That code answers an earlier attempt. On the other device, scan the code shown here again.");
    if (this.pc.signalingState !== "have-local-offer") return;
    await this.pc.setRemoteDescription({ type: "answer", sdp: toSdp(answer) });
  }

  private async describe(type: "offer" | "answer", replyTo?: Uint8Array): Promise<string> {
    if (this.pc.iceGatheringState !== "complete") {
      await new Promise<void>((done) => {
        const t = setTimeout(done, 3000);
        this.pc.addEventListener("icegatheringstatechange", () => { if (this.pc.iceGatheringState === "complete") { clearTimeout(t); done(); } });
      });
    }
    this.local = fromSdp(type, this.pc.localDescription!.sdp, replyTo);
    if (this.stun && !this.local.addresses.length) throw new Error("This device couldn't find an address to connect from. Check your internet connection and turn off any VPN.");
    if (!this.local.addresses.length) throw new Error("This device isn't on a network, or its browser is hiding it. Join Wi-Fi and turn off any VPN, then try again.");
    return encodeSignal(this.local);
  }

  private async opened() {
    this.open = true;
    this.send({ t: "hello", name: this.name });
    if (this.host) this.send({ t: "commit", hash: toHex(await sha256(new TextEncoder().encode(this.nonce))) });
  }

  /**
   * Three words from both certificates and a random number from each side. The first device commits
   * to its number before seeing the other's, so someone in between gets one blind guess at matching
   * words instead of being able to search for keys that produce them.
   */
  private async agree(theirs: string) {
    if (this.phrase) return;
    // Both sides mix the same two certificate fingerprints, so matching words mean nobody is in between.
    const prints = [this.pc.localDescription!, this.pc.remoteDescription!].map((d) => fromSdp("offer", d.sdp).fingerprint);
    prints.sort((a, b) => { for (let i = 0; i < 32; i++) if (a[i] !== b[i]) return a[i]! - b[i]!; return 0; });
    const [first, second] = this.host ? [this.nonce, theirs] : [theirs, this.nonce];
    const v = new DataView((await sha256(new TextEncoder().encode(prints.map(toHex).join("") + first + second))).buffer);
    this.phrase = [0, 4, 8].map((o) => WORDS[v.getUint32(o) % WORDS.length]).join(" ");
    // A camera reads the other screen directly, so nobody can be in between and there's nothing to confirm.
    if (this.stun) this.on.check(this.phrase); else this.confirm();
  }

  confirm() {
    if (!this.phrase || this.confirmed) return;
    this.confirmed = true;
    this.send({ t: "ready" });
    this.settle();
  }
  private settle() {
    if (!this.confirmed || !this.theyConfirmed || this.live) return;
    this.live = true;
    this.on.connected(this.phrase);
  }

  private async handshake(m: Control) {
    if (m.t === "commit" && !this.host && !this.promised) {
      this.promised = m.hash;
      this.send({ t: "nonce", value: this.nonce });
    } else if (m.t === "nonce" && this.host && !this.promised) {
      this.promised = m.value;
      this.send({ t: "nonce", value: this.nonce });
      await this.agree(m.value);
    } else if (m.t === "nonce" && !this.host && this.promised && !this.phrase) {
      if (toHex(await sha256(new TextEncoder().encode(m.value))) !== this.promised) return this.finish("lost");
      await this.agree(m.value);
    } else if (m.t === "ready") { this.theyConfirmed = true; this.settle(); }
  }

  private send(m: Control) {
    if (this.dc.readyState !== "open") return;
    for (const f of toFrames(m)) this.dc.send(f);
  }
  sendText(text: string) { this.send({ t: "text", text }); }

  sendNote(id: string, data: string, full: boolean) { this.send({ t: "note2", id, data, full }); }

  // Screen ------------------------------------------------------------
  async shareScreen(stream: MediaStream, maxBitrate: number) {
    this.stopScreen();
    this.senders = stream.getTracks().map((t) => this.pc.addTrack(t, stream));
    this.send({ t: "screen", on: true });
    for (const s of this.senders) {
      if (s.track?.kind !== "video") continue;
      const p = s.getParameters();
      if (p.encodings?.[0]) { p.encodings[0].maxBitrate = maxBitrate; await s.setParameters(p).catch(() => {}); }
    }
  }
  stopScreen() {
    if (!this.senders.length) return;
    for (const s of this.senders) this.pc.removeTrack(s);
    this.senders = [];
    this.send({ t: "screen", on: false });
  }
  private async renegotiate() {
    try {
      this.makingOffer = true;
      await this.pc.setLocalDescription();
      this.send({ t: "rtc", type: this.pc.localDescription!.type as "offer", sdp: this.pc.localDescription!.sdp });
    } catch { /* A clash with the other side's offer; the next one settles it. */ } finally { this.makingOffer = false; }
  }
  private async terms(type: "offer" | "answer", sdp: string) {
    try {
      const clash = type === "offer" && (this.makingOffer || this.pc.signalingState !== "stable");
      // If both start at once, the device that made the first code goes first.
      if (clash && this.host) return;
      await this.pc.setRemoteDescription({ type, sdp });
      if (type === "offer") {
        await this.pc.setLocalDescription();
        this.send({ t: "rtc", type: "answer", sdp: this.pc.localDescription!.sdp });
      }
    } catch { /* Malformed terms are ignored; the open link carries on. */ }
  }

  // Sending ------------------------------------------------------------
  offerFiles(batch: string, files: { id: string; file: File; path: string }[]) {
    this.outgoing.set(batch, files);
    this.send({ t: "offer", batch, files: files.map(({ id, file, path }) => ({ id, name: path, size: file.size, type: file.type })) });
  }

  private poke() { this.wake?.(); this.wake = null; }
  private pause() { return new Promise<void>((r) => { this.wake = r; }); }

  private async pump() {
    if (this.sending) return;
    for (let job = this.sendQueue.shift(); job && !this.closed; job = this.sendQueue.shift()) {
      const { file, id } = job;
      const state = (this.sending = { id, acked: 0, stop: false });
      this.send({ t: "file", id });
      let sent = 0;
      try {
        while (sent < file.size && !state.stop && !this.closed) {
          const block = await file.slice(sent, sent + BLOCK).arrayBuffer();
          if (!block.byteLength) throw new Error("empty");
          for (let at = 0; at < block.byteLength && !state.stop && !this.closed; at += MAX_MESSAGE) {
            // Wait for the network, and for the other device to finish writing to its disk.
            while ((this.dc.bufferedAmount > BUFFER || sent - state.acked > WINDOW) && !state.stop && !this.closed) await this.pause();
            if (state.stop || this.closed) break;
            const piece = new Uint8Array(block, at, Math.min(MAX_MESSAGE, block.byteLength - at));
            this.dc.send(piece);
            sent += piece.byteLength;
          }
        }
        if (!state.stop && !this.closed) this.send({ t: "end", id });
      } catch {
        if (!this.closed) { this.send({ t: "stop", id, reason: "failed" }); this.on.stopped(id, "failed", "This file changed or moved, so it couldn't be read."); }
      }
      this.sending = null;
    }
  }

  // Receiving ------------------------------------------------------------
  respond(batch: string, files: FileInfo[], yes: boolean) {
    if (yes) for (const f of files) this.accepted.add(f.id);
    else for (const f of files) this.expected.delete(f.id);
    this.send({ t: yes ? "accept" : "decline", batch });
  }

  private sink(): Worker {
    if (this.saver) return this.saver;
    const w = (this.saver = saveWorker());
    w.onmessage = (e: MessageEvent<{ id: string; type: "written" | "closed" | "failed"; bytes: number; blob: Blob; message: string }>) => {
      const m = e.data;
      const info = this.expected.get(m.id);
      if (!info) return;
      if (m.type === "written") {
        this.on.progress(m.id, m.bytes);
        const r = this.receiving;
        if (r?.info.id === m.id && (m.bytes - r.acked >= ACK_EVERY || m.bytes === info.size)) { r.acked = m.bytes; this.send({ t: "ack", id: m.id, bytes: m.bytes }); }
      } else if (m.type === "closed") {
        this.expected.delete(m.id);
        if (m.bytes !== info.size) { this.send({ t: "stop", id: m.id, reason: "failed" }); this.on.stopped(m.id, "failed", "The file arrived incomplete."); return; }
        this.send({ t: "saved", id: m.id });
        this.on.finished(m.id, info.type ? m.blob.slice(0, m.blob.size, info.type) : m.blob);
      } else this.drop(m.id, "failed", m.message);
    };
    return w;
  }

  /** Stops an incoming file and tells the sender. */
  private drop(id: string, reason: "cancelled" | "failed", message?: string) {
    this.expected.delete(id);
    this.accepted.delete(id);
    if (this.receiving?.info.id === id) this.receiving = null;
    this.saver?.postMessage({ op: "abort", id, dir: this.dir });
    this.send({ t: "stop", id, reason });
    this.on.stopped(id, reason, message);
  }

  private chunk(data: ArrayBuffer) {
    const r = this.receiving;
    if (!r) return;
    r.got += data.byteLength;
    if (r.got > r.info.size) return this.drop(r.info.id, "failed", "The other device sent more than it said it would.");
    this.sink().postMessage({ op: "write", id: r.info.id, data }, [data]);
  }

  private control(raw: string) {
    const m = this.frames.push(raw);
    if (!m) return;
    if (m.t === "commit" || m.t === "nonce" || m.t === "ready") return void this.handshake(m);
    if (!this.live && m.t !== "hello" && m.t !== "bye") return;
    switch (m.t) {
      case "hello": return this.on.hello(m.name);
      case "text": return this.on.text(m.text);
      case "note2": return this.on.note(m.id, m.data, m.full);
      case "rtc": return void this.terms(m.type, m.sdp);
      case "screen": if (!m.on) this.on.screen(null); return;
      case "bye": return this.finish("bye");
      case "offer":
        if (this.expected.size + m.files.length > 5000 || m.files.some((f) => this.expected.has(f.id))) return this.send({ t: "decline", batch: m.batch });
        for (const f of m.files) this.expected.set(f.id, f);
        return this.on.offered(m.batch, m.files);
      case "accept": {
        const files = this.outgoing.get(m.batch);
        this.outgoing.delete(m.batch);
        if (files) { this.sendQueue.push(...files); void this.pump(); }
        return;
      }
      case "decline": this.outgoing.delete(m.batch); return this.on.declined(m.batch);
      case "file": {
        const info = this.expected.get(m.id);
        // Nothing is stored unless the person here agreed to it.
        this.receiving = info && this.accepted.delete(m.id) ? { info, got: 0, acked: 0 } : null;
        if (this.receiving) this.sink().postMessage({ op: "open", id: m.id, dir: this.dir });
        return;
      }
      case "end":
        if (this.receiving?.info.id === m.id) { this.sink().postMessage({ op: "close", id: m.id, dir: this.dir }); this.receiving = null; }
        return;
      case "ack":
        if (this.sending?.id === m.id) { this.sending.acked = Math.max(this.sending.acked, m.bytes); this.poke(); }
        return this.on.progress(m.id, m.bytes);
      case "saved": return this.on.finished(m.id);
      case "stop":
        if (this.expected.has(m.id)) {
          this.expected.delete(m.id);
          this.accepted.delete(m.id);
          if (this.receiving?.info.id === m.id) this.receiving = null;
          this.saver?.postMessage({ op: "abort", id: m.id, dir: this.dir });
        } else this.halt(m.id);
        return this.on.stopped(m.id, m.reason);
    }
  }

  private halt(id: string) {
    this.sendQueue = this.sendQueue.filter((j) => j.id !== id);
    if (this.sending?.id === id) { this.sending.stop = true; this.poke(); }
  }

  cancel(id: string) {
    if (this.expected.has(id)) return this.drop(id, "cancelled");
    this.halt(id);
    this.send({ t: "stop", id, reason: "cancelled" });
    this.on.stopped(id, "cancelled");
  }

  close() {
    this.send({ t: "bye" });
    // A moment for the goodbye to leave before the line is cut.
    setTimeout(() => this.finish(null), 150);
  }

  private finish(reason: "lost" | "bye" | null) {
    if (this.closed) return;
    this.closed = true;
    this.poke();
    this.dc.onclose = null;
    this.pc.close();
    this.saver?.terminate();
    if (reason) this.on.closed(reason);
  }
  /** Ends a connection that never opened. */
  discard() { this.finish(null); }
}

export { decodeSignal };
