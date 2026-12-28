import { splitBlock } from "@tiptap/pm/commands";
import { type Node, Schema } from "@tiptap/pm/model";
import { splitListItem } from "@tiptap/pm/schema-list";
import { type Command, EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { ySyncPlugin } from "@tiptap/y-tiptap";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { ownLine } from "@/features/tools/together/note-caret";

const schema = new Schema({ nodes: { doc: { content: "block+" }, paragraph: { group: "block", content: "text*" }, list: { group: "block", content: "item+" }, item: { content: "paragraph block*" }, text: {} } });
const WORDS = ["alpha one two three", "bravo four five six", "charlie seven eight"];

/** One person's editor, without a page to draw on. */
function person(start: Uint8Array) {
  const doc = new Y.Doc(); Y.applyUpdate(doc, start);
  const plugins = [ownLine(doc), ySyncPlugin(doc.getXmlFragment("n"))];
  const view = { state: EditorState.create({ schema, plugins }), hasFocus: () => false, dispatch(tr: Transaction) { const prev = view.state; view.state = prev.apply(tr); for (const v of drawn) v?.update?.(view as unknown as EditorView, prev); } };
  const drawn: ReturnType<NonNullable<(typeof plugins)[number]["spec"]["view"]>>[] = [];
  for (const p of plugins) drawn.push(p.spec.view!(view as unknown as EditorView));
  return { doc, view, inbox: [] as Uint8Array[] };
}
const lines = (doc: Node) => { const out: string[] = []; doc.descendants((n) => { if (n.isTextblock) out.push(n.textContent); }); return out; };

/** Three people press Enter and type at once, with their changes arriving in a random order. */
function round(seed: number, inList: boolean) {
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const first = new Y.Doc(), line = new Y.XmlElement("paragraph"); line.insert(0, [new Y.XmlText("Trip plan")]);
  let top = line; if (inList) { const item = new Y.XmlElement("item"); item.insert(0, [line]); top = new Y.XmlElement("list"); top.insert(0, [item]); }
  first.getXmlFragment("n").insert(0, [top]);
  const people = WORDS.map(() => person(Y.encodeStateAsUpdate(first))), keys = WORDS.map((w) => ["Enter", ...w]), pace = 0.2 + random() * 0.6;
  const enter: Command = inList ? splitListItem(schema.nodes.item!) : splitBlock;
  people.forEach((p, i) => {
    p.doc.on("update", (u: Uint8Array, from: unknown) => { if (from !== "net") people.forEach((o, j) => { if (j !== i) o.inbox.push(u); }); });
    p.view.dispatch(p.view.state.tr.setSelection(TextSelection.atEnd(p.view.state.doc)));
  });
  while (keys.some((k) => k.length) || people.some((p) => p.inbox.length)) {
    const i = Math.floor(random() * 3), { view, doc, inbox } = people[i]!;
    if (random() >= pace) { const u = inbox.shift(); if (u) Y.applyUpdate(doc, u, "net"); continue; }
    const key = keys[i]!.shift();
    if (key === "Enter") enter(view.state, view.dispatch); else if (key) view.dispatch(view.state.tr.insertText(key));
  }
  return people.map((p) => lines(p.view.state.doc));
}

test.each([["paragraphs", false], ["lists", true]])("everyone keeps their own line when typing at once: %s", (_, inList) => {
  for (let seed = 1; seed <= 400; seed++) {
    const [a, b, c] = round(seed, inList);
    expect(b, `seed ${seed}`).toEqual(a); expect(c, `seed ${seed}`).toEqual(a);
    expect([...a!].sort(), `seed ${seed}`).toEqual(["Trip plan", ...WORDS].sort());
  }
}, 30000);
