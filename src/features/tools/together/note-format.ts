import { Mark } from "@tiptap/core";
import { Highlight } from "@tiptap/extension-highlight";
import type { Attrs } from "@tiptap/pm/model";
import { TableCell, TableHeader } from "@tiptap/extension-table";

/**
 * Text colour, size and font. Other people's edits arrive as data, so a note only ever holds a
 * name from these lists, never a style of its own. globals.css has versions for dark mode.
 */
export const COLOURS = { red: "#b3261e", orange: "#9a4a00", green: "#0b6e4f", blue: "#1d5fd1", pink: "#b0186b", grey: "#5f6963" } as const;
export const TINTS = { lime: "#c9f568", yellow: "#ffe27a", pink: "#ffc4dd", blue: "#bfe0ff" } as const;
export const SIZES = { small: "0.85em", large: "1.3em", huge: "1.75em" } as const;
export const FONTS = { serif: "Georgia, 'Times New Roman', serif", mono: "ui-monospace, Menlo, Consolas, monospace" } as const;
export type Look = { colour?: string | null; size?: string | null; font?: string | null };

const own = (list: object, v: unknown): string | null => (typeof v === "string" && Object.hasOwn(list, v) ? v : null);
const named = (name: string, list: Record<string, string>, css: string) => ({
  default: null,
  parseHTML: (e: HTMLElement) => own(list, e.getAttribute(`data-${name}`)),
  renderHTML: (a: Record<string, unknown>) => { const v = own(list, a[name]); return v ? { [`data-${name}`]: v, style: `${css}: ${list[v]}` } : {}; },
});

declare module "@tiptap/core" {
  interface Commands<ReturnType> { look: { /** Changes only what's named. Nothing (null) goes back to normal. */ setLook: (look: Look) => ReturnType } }
}

export const LookMark = Mark.create({
  name: "look",
  addAttributes: () => ({ colour: named("colour", COLOURS, "color"), size: named("size", SIZES, "font-size"), font: named("font", FONTS, "font-family") }),
  parseHTML: () => ["colour", "size", "font"].map((n) => ({ tag: `span[data-${n}]` })),
  renderHTML: ({ HTMLAttributes }) => ["span", HTMLAttributes, 0],
  addCommands() {
    const type = () => this.type;
    return {
      setLook: (look) => ({ tr, state, dispatch }) => {
        // Each piece of text keeps its other settings. With none left, the mark goes too.
        const next = (had?: Attrs) => { const all = { ...had, ...look }; return Object.values(all).some(Boolean) ? type().create(all) : null; };
        const { from, to, empty, $from } = tr.selection;
        if (!dispatch) return true;
        if (empty) {
          const marks = tr.storedMarks ?? state.storedMarks ?? $from.marks(), mark = next(type().isInSet(marks)?.attrs);
          tr.setStoredMarks(mark ? mark.addToSet(marks) : type().removeFromSet(marks));
        } else {
          tr.doc.nodesBetween(from, to, (node, pos, parent) => {
            if (!node.isText || !parent?.type.allowsMarkType(type())) return;
            const start = Math.max(pos, from), end = Math.min(pos + node.nodeSize, to), mark = next(type().isInSet(node.marks)?.attrs);
            if (mark) tr.addMark(start, end, mark); else tr.removeMark(start, end, type());
          });
        }
        return true;
      },
    };
  },
});

export const Tinted = Highlight.extend({
  addAttributes: () => ({ tint: named("tint", TINTS, "background-color") }),
});

/** Column widths can't be changed here, so they aren't taken from anyone else either. */
const plainCell = (parent: (() => object) | null | undefined) => { const { colwidth: _, ...rest } = (parent?.() ?? {}) as Record<string, object>; return rest; };
export const Cell = TableCell.extend({ addAttributes() { return plainCell(this.parent); } });
export const HeadCell = TableHeader.extend({ addAttributes() { return plainCell(this.parent); } });
