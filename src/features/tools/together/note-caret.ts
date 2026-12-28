import { Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { type EditorState, Plugin } from "@tiptap/pm/state";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import * as Y from "yjs";

type Caret = { anchor: Y.RelativePosition | null; head: Y.RelativePosition | null; absAnchor: number | null; absHead: number | null };
type Binding = { type: Y.XmlFragment; mapping: Map<unknown, unknown>; beforeTransactionSelection: Caret | null };
const bindingOf = (state: EditorState) => ySyncPluginKey.getState(state)?.binding as Binding | null | undefined;

/** True while the line that holds this position is still in the note. */
function inNote(doc: Y.Doc, at: Y.RelativePosition | null) {
  const found = at && Y.createAbsolutePositionFromRelativePosition(at, doc);
  if (!found) return false;
  for (let item = found.type._item; item; item = (item.parent as Y.AbstractType<unknown>)._item) if (item.deleted) return false;
  return true;
}

/** Tells the shared note which unchanged lines were only copied by an edit, so a new line can't be mistaken for its neighbour. */
function matchLines(before: Node, after: Node, shared: Y.XmlFragment, mapping: Binding["mapping"]) {
  const lines = shared.toArray(), kept = new Set(after.children);
  for (let i = 0; i < Math.min(before.childCount, after.childCount); i++) {
    const old = before.child(i), now = after.child(i), line = lines[i];
    if (old === now) continue;
    if (kept.has(old) || !(line instanceof Y.XmlElement) || mapping.get(line) !== old) return;
    if (!old.eq(now)) { if (old.type === now.type && !old.isTextblock) matchLines(old, now, line, mapping); return; }
    mapping.set(line, now);
  }
}

/**
 * Keeps everyone on their own line when several people type at once. The editor library tells lines apart
 * by their text, so with empty lines about it could put you on someone else's. Must run before Collaboration.
 */
export function ownLine(doc: Y.Doc) {
  return new Plugin({
    view(view) {
      // The library's guess at where your caret went is only useful once your line is gone.
      const settle = () => {
        const caret = bindingOf(view.state)?.beforeTransactionSelection;
        if (caret && inNote(doc, caret.anchor) && inNote(doc, caret.head)) caret.absAnchor = caret.absHead = null;
      };
      doc.on("beforeObserverCalls", settle);
      return {
        update(_, prev) {
          const binding = bindingOf(view.state);
          if (binding && prev.doc !== view.state.doc && !ySyncPluginKey.getState(view.state)?.isChangeOrigin) matchLines(prev.doc, view.state.doc, binding.type, binding.mapping);
        },
        destroy: () => doc.off("beforeObserverCalls", settle),
      };
    },
  });
}

export const OwnLine = Extension.create<{ doc: Y.Doc | null }>({
  name: "ownLine",
  priority: 2000,
  addOptions: () => ({ doc: null }),
  addProseMirrorPlugins() { return this.options.doc ? [ownLine(this.options.doc)] : []; },
});
