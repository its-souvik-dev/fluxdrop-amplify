"use client";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { ALargeSmall, AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, CalendarDays, Check, ChevronDown, Code, Highlighter, IndentDecrease, IndentIncrease, Italic, Link2, List, ListChecks, ListOrdered, Minus, Palette, Plus, Quote, Redo2, RemoveFormatting, SquareCode, Strikethrough, Subscript, Superscript, Table, Underline, Undo2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";
import { COLOURS, FONTS, SIZES, TINTS } from "./note-format";

const STYLES = [["0", "Normal text"], ["1", "Title"], ["2", "Heading"], ["3", "Subheading"]] as const;
const TOOL = "h-11 shrink-0 place-items-center rounded-[5px] disabled:opacity-35 sm:h-9 [&_svg]:size-[18px]";
const word = (s: string) => s[0]!.toUpperCase() + s.slice(1);

// Keeping focus in the note stops a phone's keyboard from closing at every tap.
const Tool = ({ name, icon, on, off, go }: { name: string; icon: ReactNode; on?: boolean; off?: boolean; go: () => void }) => (
  <button type="button" aria-label={name} title={name} aria-pressed={on} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={go}
    className={cn("grid w-11 sm:w-9", TOOL, on ? "bg-main text-on-main" : "hover:not-disabled:bg-raised")}>{icon}</button>
);
const Gap = () => <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-line-strong/50" />;

function Menu({ name, icon, on, editor, children }: { name: string; icon: ReactNode; on?: boolean; editor: Editor; children: ReactNode }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={name} title={name} className={cn("flex items-center gap-0.5 px-2 hover:bg-raised data-[state=open]:bg-raised", TOOL, on && "bg-raised")}>{icon}<ChevronDown className="!size-3.5 text-soft" aria-hidden="true" /></DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} collisionPadding={8} onCloseAutoFocus={(e) => { e.preventDefault(); if (!document.activeElement?.closest("[data-link-form]")) editor.commands.focus(); }}
          className="z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-56 overflow-y-auto rounded-[8px] border border-line-strong bg-panel p-1.5 text-ink shadow-lg">{children}</DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
const ROW = "flex min-h-11 cursor-pointer items-center gap-3 rounded-[4px] px-2.5 outline-none data-[highlighted]:bg-raised sm:min-h-9 [&_svg]:size-[18px]";
/** Give `on` for something that's either chosen or not. */
const Item = ({ name, icon, on, go, style }: { name: string; icon?: ReactNode; on?: boolean; go: () => void; style?: React.CSSProperties }) => {
  const inside = <>{icon}<span style={style}>{name}</span>{on && <Check className="ml-auto" aria-hidden="true" />}</>;
  return on === undefined ? <DropdownMenu.Item onSelect={go} className={ROW}>{inside}</DropdownMenu.Item> : <DropdownMenu.CheckboxItem checked={on} onSelect={go} className={ROW}>{inside}</DropdownMenu.CheckboxItem>;
};
const Label = ({ children }: { children: string }) => <DropdownMenu.Label className="px-2.5 pt-2 pb-1 text-sm text-soft">{children}</DropdownMenu.Label>;
const Line = () => <DropdownMenu.Separator className="my-1.5 h-px bg-line" />;
const Swatch = ({ name, on, go, children }: { name: string; on: boolean; go: () => void; children: ReactNode }) => (
  <DropdownMenu.CheckboxItem checked={on} aria-label={name} title={name} onSelect={go} className={cn("grid size-11 cursor-pointer place-items-center rounded-[5px] border outline-none data-[highlighted]:bg-raised", on && "border-2 border-ink")}>{children}</DropdownMenu.CheckboxItem>
);

export function Toolbar({ editor }: { editor: Editor }) {
  const [linking, setLinking] = useState<string | null>(null);
  const s = useEditorState({ editor, selector: ({ editor: e }) => ({
    style: String([1, 2, 3].find((level) => e.isActive("heading", { level })) ?? 0),
    bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"), link: e.isActive("link"),
    sub: e.isActive("subscript"), sup: e.isActive("superscript"), inline: e.isActive("code"),
    highlight: e.isActive("highlight"), tint: (e.getAttributes("highlight").tint ?? null) as string | null,
    colour: (e.getAttributes("look").colour ?? null) as string | null, size: (e.getAttributes("look").size ?? null) as string | null, font: (e.getAttributes("look").font ?? null) as string | null,
    bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), task: e.isActive("taskList"), quote: e.isActive("blockquote"), code: e.isActive("codeBlock"), table: e.isActive("table"),
    align: ["center", "right", "justify"].find((textAlign) => e.isActive({ textAlign })) ?? "left",
    deeper: e.can().sinkListItem("listItem") || e.can().sinkListItem("taskItem"), listed: e.isActive("listItem") || e.isActive("taskItem"),
    undo: e.can().undo(), redo: e.can().redo(),
  }) });
  const c = () => editor.chain().focus();
  const item = () => (editor.isActive("taskItem") ? "taskItem" : "listItem");
  const setLink = () => {
    const href = linking!.trim();
    const ok = href ? c().extendMarkRange("link").setLink({ href: /^[a-z][\w+.-]*:/i.test(href) ? href : `https://${href}` }).run() : c().extendMarkRange("link").unsetLink().run();
    if (ok) setLinking(null);
  };
  const AlignIcon = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify }[s.align]!;
  return (
    <div className="sticky top-0 z-10 border-b bg-panel">
      <div role="toolbar" aria-label="Writing tools" className="flex items-center gap-0.5 overflow-x-auto p-1 lg:flex-wrap">
        <Tool name="Undo" icon={<Undo2 />} off={!s.undo} go={() => c().undo().run()} />
        <Tool name="Redo" icon={<Redo2 />} off={!s.redo} go={() => c().redo().run()} />
        <Gap />
        <select aria-label="Text style" value={s.style} onChange={(e) => { const level = Number(e.target.value); if (level) c().setHeading({ level: level as 1 | 2 | 3 }).run(); else c().setParagraph().run(); }} className="h-11 shrink-0 rounded-[5px] bg-panel px-2 text-[15px] hover:bg-raised sm:h-9">
          {STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Menu name="Font and size" icon={<ALargeSmall />} on={!!(s.size || s.font || s.sub || s.sup || s.inline)} editor={editor}>
          <Label>Size</Label>
          <Item name="Normal size" on={!s.size} go={() => c().setLook({ size: null }).run()} />
          {Object.keys(SIZES).map((k) => <Item key={k} name={word(k)} on={s.size === k} go={() => c().setLook({ size: k }).run()} />)}
          <Line /><Label>Font</Label>
          <Item name="Normal font" on={!s.font} go={() => c().setLook({ font: null }).run()} />
          {Object.entries(FONTS).map(([k, fontFamily]) => <Item key={k} name={k === "mono" ? "Typewriter" : "Serif"} style={{ fontFamily }} on={s.font === k} go={() => c().setLook({ font: k }).run()} />)}
          <Line />
          <Item name="Superscript" icon={<Superscript />} on={s.sup} go={() => c().unsetSubscript().toggleSuperscript().run()} />
          <Item name="Subscript" icon={<Subscript />} on={s.sub} go={() => c().unsetSuperscript().toggleSubscript().run()} />
          <Item name="Code in a line" icon={<Code />} on={s.inline} go={() => c().toggleCode().run()} />
        </Menu>
        <Gap />
        <Tool name="Bold" icon={<Bold />} on={s.bold} go={() => c().toggleBold().run()} />
        <Tool name="Italic" icon={<Italic />} on={s.italic} go={() => c().toggleItalic().run()} />
        <Tool name="Underline" icon={<Underline />} on={s.underline} go={() => c().toggleUnderline().run()} />
        <Tool name="Strikethrough" icon={<Strikethrough />} on={s.strike} go={() => c().toggleStrike().run()} />
        <Tool name="Highlight" icon={<Highlighter />} on={s.highlight} go={() => c().toggleHighlight().run()} />
        <Menu name="Colours" icon={<Palette />} on={!!(s.colour || s.tint)} editor={editor}>
          <Label>Text</Label>
          <div className="note-swatches grid grid-cols-4 gap-1 px-1">
            <Swatch name="Normal text colour" on={!s.colour} go={() => c().setLook({ colour: null }).run()}><span className="font-semibold">A</span></Swatch>
            {Object.keys(COLOURS).map((k) => <Swatch key={k} name={`${word(k)} text`} on={s.colour === k} go={() => c().setLook({ colour: k }).run()}><span data-colour={k} className="font-semibold">A</span></Swatch>)}
          </div>
          <Label>Highlight</Label>
          <div className="grid grid-cols-4 gap-1 px-1">
            {Object.entries(TINTS).map(([k, background]) => <Swatch key={k} name={`${word(k)} highlight`} on={s.highlight && (s.tint ?? "lime") === k} go={() => c().setMark("highlight", { tint: k }).run()}><span className="size-6 rounded-[3px]" style={{ background }} /></Swatch>)}
          </div>
          <Item name="Remove highlight" go={() => c().unsetHighlight().run()} />
        </Menu>
        <Tool name="Link" icon={<Link2 />} on={s.link} go={() => setLinking(linking === null ? String(editor.getAttributes("link").href ?? "") : null)} />
        <Gap />
        <Tool name="Bulleted list" icon={<List />} on={s.bullet} go={() => c().toggleBulletList().run()} />
        <Tool name="Numbered list" icon={<ListOrdered />} on={s.ordered} go={() => c().toggleOrderedList().run()} />
        <Tool name="Checklist" icon={<ListChecks />} on={s.task} go={() => c().toggleTaskList().run()} />
        {s.listed && <><Tool name="Move in" icon={<IndentIncrease />} off={!s.deeper} go={() => c().sinkListItem(item()).run()} /><Tool name="Move out" icon={<IndentDecrease />} go={() => c().liftListItem(item()).run()} /></>}
        <Menu name="Align" icon={<AlignIcon />} editor={editor}>
          <Item name="Align left" icon={<AlignLeft />} on={s.align === "left"} go={() => c().unsetTextAlign().run()} />
          <Item name="Align centre" icon={<AlignCenter />} on={s.align === "center"} go={() => c().setTextAlign("center").run()} />
          <Item name="Align right" icon={<AlignRight />} on={s.align === "right"} go={() => c().setTextAlign("right").run()} />
          <Item name="Justify" icon={<AlignJustify />} on={s.align === "justify"} go={() => c().setTextAlign("justify").run()} />
        </Menu>
        <Gap />
        <Menu name="Insert" icon={<Plus />} editor={editor}>
          {!s.table && <Item name="Table" icon={<Table />} go={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />}
          <Item name="Quote" icon={<Quote />} on={s.quote} go={() => c().toggleBlockquote().run()} />
          <Item name="Code block" icon={<SquareCode />} on={s.code} go={() => c().toggleCodeBlock().run()} />
          <Item name="Dividing line" icon={<Minus />} go={() => c().setHorizontalRule().run()} />
          <Item name="Today’s date" icon={<CalendarDays />} go={() => c().insertContent(new Date().toLocaleDateString(undefined, { dateStyle: "long" })).run()} />
        </Menu>
        <Tool name="Clear formatting" icon={<RemoveFormatting />} go={() => c().unsetAllMarks().clearNodes().unsetTextAlign().run()} />
      </div>
      {s.table && (
        <div role="toolbar" aria-label="Table tools" className="flex items-center gap-1 overflow-x-auto border-t px-1.5 py-1 [&_button]:min-h-11 [&_button]:shrink-0 [&_button]:rounded-[5px] [&_button]:px-2.5 [&_button]:text-[15px] hover:[&_button:hover]:bg-raised sm:[&_button]:min-h-9">
          {([["Add row", () => c().addRowAfter()], ["Add column", () => c().addColumnAfter()], ["Delete row", () => c().deleteRow()], ["Delete column", () => c().deleteColumn()], ["Delete table", () => c().deleteTable()]] as const).map(([n, go]) => <button key={n} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go().run()}>{n}</button>)}
        </div>
      )}
      {linking !== null && (
        <form data-link-form className="flex flex-wrap gap-2 border-t p-2" onSubmit={(e) => { e.preventDefault(); setLink(); }}>
          <input autoFocus aria-label="Link address" placeholder="example.com" value={linking} onChange={(e) => setLinking(e.target.value)} className="h-11 min-w-0 grow rounded-[6px] border border-line-strong bg-panel px-3" />
          <Button type="submit">{linking.trim() || !s.link ? "Add link" : "Remove link"}</Button><Button variant="ghost" onClick={() => setLinking(null)}>Cancel</Button>
        </form>
      )}
    </div>
  );
}
