"use client";
import { Collaboration } from "@tiptap/extension-collaboration";
import { CollaborationCaret } from "@tiptap/extension-collaboration-caret";
import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TextAlign } from "@tiptap/extension-text-align";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { AlignCenter, AlignLeft, AlignRight, Bold, Check, Code, Copy, Download, Highlighter, Italic, Link2, List, ListChecks, ListOrdered, Minus, Quote, Redo2, RemoveFormatting, Strikethrough, Underline, Undo2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { copyText, saveFile } from "@/lib/download";
import { noteBody, noteDoc, notePresence, oldText } from "@/stores/notes";
import { cn } from "@/utils/cn";
import { plural, safeName } from "@/utils/format";

export function NoteEditor({ id, title }: { id: string; title: string }) {
  const editor = useEditor({
    injectCSS: false,
    immediatelyRender: true,
    extensions: [
      // Undo comes from Collaboration, which only takes back your own changes.
      StarterKit.configure({ undoRedo: false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false, defaultProtocol: "https", protocols: ["mailto", "tel"], HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } } }),
      TaskList, TaskItem.configure({ nested: true }), Highlight, TextAlign.configure({ types: ["heading", "paragraph"] }), Markdown,
      Placeholder.configure({ placeholder: "Write something…" }),
      Collaboration.configure({ fragment: noteBody(noteDoc(id)!) }),
      CollaborationCaret.configure({ provider: { awareness: notePresence(id) }, user: notePresence(id).getLocalState()?.user ?? { name: "Guest", color: "#0b6e4f" } }),
    ],
    editorProps: { attributes: { "aria-label": "Note", "aria-multiline": "true", role: "textbox", "data-testid": "note", class: "note" } },
    onCreate({ editor }) {
      const doc = noteDoc(id), old = doc && oldText(doc);
      if (!old?.length) return;
      if (!noteBody(doc!).length) editor.commands.setContent(old.toString(), { contentType: "markdown" });
      old.delete(0, old.length);
    },
  });
  if (!editor) return null;
  return (
    <div>
      <Toolbar editor={editor} />
      <EditorContent editor={editor} className="border border-line-strong bg-panel" />
      <Footer editor={editor} title={title} />
    </div>
  );
}

const STYLES = [["0", "Normal text"], ["1", "Title"], ["2", "Heading"], ["3", "Subheading"]] as const;

function Toolbar({ editor }: { editor: Editor }) {
  const [linking, setLinking] = useState<string | null>(null);
  const s = useEditorState({ editor, selector: ({ editor: e }) => ({
    style: String([1, 2, 3].find((level) => e.isActive("heading", { level })) ?? 0),
    bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"), highlight: e.isActive("highlight"), link: e.isActive("link"),
    bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), task: e.isActive("taskList"), quote: e.isActive("blockquote"), code: e.isActive("codeBlock"),
    center: e.isActive({ textAlign: "center" }), right: e.isActive({ textAlign: "right" }), undo: e.can().undo(), redo: e.can().redo(),
  }) });
  const c = () => editor.chain().focus();
  const T = ({ name, icon, on, off, go }: { name: string; icon: ReactNode; on?: boolean; off?: boolean; go: () => void }) => (
    // Keeping focus in the note stops a phone's keyboard from closing at every tap.
    <button type="button" aria-label={name} title={name} aria-pressed={on} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={go}
      className={cn("grid size-11 place-items-center rounded-[5px] disabled:opacity-35 sm:size-9 [&_svg]:size-[18px]", on ? "bg-main text-on-main" : "hover:not-disabled:bg-panel")}>{icon}</button>
  );
  const Gap = () => <span aria-hidden="true" className="mx-1 h-6 w-px bg-line-strong/50 max-sm:hidden" />;
  const setLink = () => {
    const href = linking!.trim();
    const ok = href ? c().extendMarkRange("link").setLink({ href: /^[a-z][\w+.-]*:/i.test(href) ? href : `https://${href}` }).run() : c().extendMarkRange("link").unsetLink().run();
    if (ok) setLinking(null);
  };
  return (
    <div className="sticky top-0 z-10 border border-b-0 border-line-strong bg-raised">
      <div role="toolbar" aria-label="Writing tools" className="flex flex-wrap items-center gap-0.5 p-1">
        <T name="Undo" icon={<Undo2 />} off={!s.undo} go={() => c().undo().run()} />
        <T name="Redo" icon={<Redo2 />} off={!s.redo} go={() => c().redo().run()} />
        <Gap />
        <select aria-label="Text style" value={s.style} onChange={(e) => { const level = Number(e.target.value); if (level) c().setHeading({ level: level as 1 | 2 | 3 }).run(); else c().setParagraph().run(); }} className="h-10 rounded-[5px] border border-line-strong bg-panel px-2 text-[15px]">
          {STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Gap />
        <T name="Bold" icon={<Bold />} on={s.bold} go={() => c().toggleBold().run()} />
        <T name="Italic" icon={<Italic />} on={s.italic} go={() => c().toggleItalic().run()} />
        <T name="Underline" icon={<Underline />} on={s.underline} go={() => c().toggleUnderline().run()} />
        <T name="Strikethrough" icon={<Strikethrough />} on={s.strike} go={() => c().toggleStrike().run()} />
        <T name="Highlight" icon={<Highlighter />} on={s.highlight} go={() => c().toggleHighlight().run()} />
        <T name="Link" icon={<Link2 />} on={s.link} go={() => setLinking(linking === null ? String(editor.getAttributes("link").href ?? "") : null)} />
        <Gap />
        <T name="Bulleted list" icon={<List />} on={s.bullet} go={() => c().toggleBulletList().run()} />
        <T name="Numbered list" icon={<ListOrdered />} on={s.ordered} go={() => c().toggleOrderedList().run()} />
        <T name="Checklist" icon={<ListChecks />} on={s.task} go={() => c().toggleTaskList().run()} />
        <T name="Quote" icon={<Quote />} on={s.quote} go={() => c().toggleBlockquote().run()} />
        <T name="Code" icon={<Code />} on={s.code} go={() => c().toggleCodeBlock().run()} />
        <T name="Dividing line" icon={<Minus />} go={() => c().setHorizontalRule().run()} />
        <Gap />
        <T name="Align left" icon={<AlignLeft />} on={!s.center && !s.right} go={() => c().unsetTextAlign().run()} />
        <T name="Align centre" icon={<AlignCenter />} on={s.center} go={() => c().setTextAlign("center").run()} />
        <T name="Align right" icon={<AlignRight />} on={s.right} go={() => c().setTextAlign("right").run()} />
        <Gap />
        <T name="Clear formatting" icon={<RemoveFormatting />} go={() => c().unsetAllMarks().clearNodes().unsetTextAlign().run()} />
      </div>
      {linking !== null && (
        <form className="flex flex-wrap gap-2 border-t border-line-strong p-2" onSubmit={(e) => { e.preventDefault(); setLink(); }}>
          <input autoFocus aria-label="Link address" placeholder="example.com" value={linking} onChange={(e) => setLinking(e.target.value)} className="h-11 min-w-0 grow rounded-[6px] border border-line-strong bg-panel px-3" />
          <Button type="submit">{linking.trim() || !s.link ? "Add link" : "Remove link"}</Button><Button variant="ghost" onClick={() => setLinking(null)}>Cancel</Button>
        </form>
      )}
    </div>
  );
}

function Footer({ editor, title }: { editor: Editor; title: string }) {
  const text = useEditorState({ editor, selector: ({ editor: e }) => e.getText({ blockSeparator: "\n" }) });
  const [copied, setCopied] = useState(false);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const copy = async () => {
    let ok = false;
    try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([editor.getHTML()], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]); ok = true; } catch { ok = await copyText(text); }
    setCopied(ok); setTimeout(() => setCopied(false), 1500);
  };
  const save = (kind: "md" | "txt" | "html") => {
    const body = kind === "md" ? editor.getMarkdown() : kind === "txt" ? text : `<!doctype html><meta charset="utf-8"><title>${title.replace(/[&<]/g, (x) => (x === "&" ? "&amp;" : "&lt;"))}</title>\n${editor.getHTML()}`;
    saveFile(new Blob([body], { type: kind === "md" ? "text/markdown" : kind === "txt" ? "text/plain" : "text/html" }), `${safeName(title)}.${kind}`);
  };
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="font-mono text-sm text-soft">{plural(words, "word")}, {plural(text.length, "character")}</p>
      <div className="flex gap-2">
        <Button variant="quiet" disabled={!words} onClick={() => void copy()}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild><Button variant="quiet" disabled={!words}><Download />Save as</Button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-52 rounded-[6px] border border-line-strong bg-panel p-1 text-ink shadow-lg">
            {([["txt", "Plain text"], ["md", "Markdown"], ["html", "Web page, with formatting"]] as const).map(([k, l]) => <DropdownMenu.Item key={k} onSelect={() => save(k)} className="flex min-h-11 cursor-pointer items-center rounded-[4px] px-3 outline-none data-[highlighted]:bg-raised">{l}</DropdownMenu.Item>)}
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </div>
  );
}
