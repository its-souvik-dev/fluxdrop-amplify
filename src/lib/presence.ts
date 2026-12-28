import * as Y from "yjs";

/** Dark enough for white names on top. */
const COLOURS = ["#0b6e4f", "#1d5fd1", "#a8281a", "#8a4b00", "#b0186b", "#00707f", "#565a00", "#4a4f55"];
export interface Person { name: string; color: string }
export interface Presence { user?: Person; cursor?: { anchor: unknown; head: unknown } | null }

export const colourFor = (id: number) => COLOURS[id % COLOURS.length]!;
export const cleanName = (v: unknown) => (typeof v === "string" ? v.replace(/[\p{C}]/gu, "").trim().slice(0, 24) : "") || "Guest";

/**
 * Who is in a note and where their cursor is, in the shape the editor's cursor plugin expects.
 * Unlike the usual library, it sends nothing while people are idle, so the service can sleep.
 */
export class Awareness {
  readonly states = new Map<number, Presence>();
  readonly clientID: number;
  /** Called when this person's own details change. */
  onLocal: (() => void) | null = null;
  private heard = new Map<string, Set<(...a: unknown[]) => void>>();
  constructor(readonly doc: Y.Doc) { this.clientID = doc.clientID; }

  getStates() { return this.states; }
  getLocalState() { return this.states.get(this.clientID) ?? null; }
  setLocalState(s: Presence | null) { if (s) this.put(this.clientID, s, "local"); else this.drop([this.clientID], "local"); this.onLocal?.(); }
  setLocalStateField(k: keyof Presence, v: unknown) { this.setLocalState({ ...this.getLocalState(), [k]: v }); }
  on(name: string, f: (...a: unknown[]) => void) { if (!this.heard.has(name)) this.heard.set(name, new Set()); this.heard.get(name)!.add(f); }
  off(name: string, f: (...a: unknown[]) => void) { this.heard.get(name)?.delete(f); }

  /** Details from someone else, checked before the editor uses them. */
  receive(id: number, raw: unknown) {
    if (id === this.clientID || !Number.isSafeInteger(id)) return;
    const r = (raw && typeof raw === "object" ? raw : {}) as { user?: { name?: unknown }; cursor?: { anchor: unknown; head: unknown } };
    let cursor: Presence["cursor"] = null;
    try {
      if (r.cursor) {
        for (const p of [r.cursor.anchor, r.cursor.head]) Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(p), this.doc);
        cursor = { anchor: r.cursor.anchor, head: r.cursor.head };
      }
    } catch { /* Shown without a cursor. */ }
    this.put(id, { user: { name: cleanName(r.user?.name), color: colourFor(id) }, cursor }, "room");
  }
  forget(ids = [...this.states.keys()].filter((k) => k !== this.clientID)) { if (ids.length) this.drop(ids, "room"); }

  private put(id: number, s: Presence, origin: string) { const had = this.states.has(id); this.states.set(id, s); this.emit(had ? [] : [id], had ? [id] : [], [], origin); }
  private drop(ids: number[], origin: string) { for (const id of ids) this.states.delete(id); this.emit([], [], ids, origin); }
  private emit(added: number[], updated: number[], removed: number[], origin: string) {
    for (const name of ["change", "update"]) for (const f of [...(this.heard.get(name) ?? [])]) f({ added, updated, removed }, origin);
  }
}
