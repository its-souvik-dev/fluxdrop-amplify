"use client";
import { Collaboration } from "@tiptap/extension-collaboration";
import { CollaborationCaret } from "@tiptap/extension-collaboration-caret";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Subscript } from "@tiptap/extension-subscript";
import { Superscript } from "@tiptap/extension-superscript";
import { Table, TableRow } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { Check, Copy, Download, X } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { copyText, saveFile } from "@/lib/download";
import { noteBody, noteDoc, notePresence, oldText } from "@/stores/notes";
import { plural, safeName } from "@/utils/format";
import { OwnLine } from "./note-caret";
import { Cell, HeadCell, LookMark, Tinted } from "./note-format";
import { Toolbar } from "./note-toolbar";

/** `bar` draws the note's top edge, and is given the copy button to place in it. */
export function NoteEditor({ id, title, bar }: { id: string; title: string; bar: (copy: ReactNode) => ReactNode }) {
  const editor = useEditor({
    injectCSS: false,
    immediatelyRender: true,
    extensions: [
      // Undo comes from Collaboration, which only takes back your own changes.
      StarterKit.configure({ undoRedo: false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false, defaultProtocol: "https", protocols: ["mailto", "tel"], HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } } }),
      TaskList, TaskItem.configure({ nested: true }), Tinted, LookMark, Subscript, Superscript,
      Table.configure({ resizable: false, renderWrapper: true }), TableRow, HeadCell, Cell, TextAlign.configure({ types: ["heading", "paragraph"] }), Markdown,
      Placeholder.configure({ placeholder: "Write something…" }),
      OwnLine.configure({ doc: noteDoc(id)! }),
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
      {bar(<CopyAll editor={editor} />)}
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
      <Footer editor={editor} title={title} />
    </div>
  );
}

/** Copies the whole note. Apps that take formatting get it, the rest get plain text. */
function CopyAll({ editor }: { editor: Editor }) {
  const empty = useEditorState({ editor, selector: ({ editor: e }) => !e.getText().trim() });
  const [state, setState] = useState<"" | "done" | "failed">("");
  const copy = async () => {
    const text = editor.getText({ blockSeparator: "\n" });
    let ok = false;
    try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([editor.getHTML()], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]); ok = true; } catch { ok = await copyText(text); }
    setState(ok ? "done" : "failed"); setTimeout(() => setState(""), 1800);
  };
  const label = state === "done" ? "Copied" : state === "failed" ? "Couldn’t copy" : "Copy all";
  return <Button variant="ghost" size="icon" title={label} aria-label={label} className={state === "failed" ? "text-danger" : undefined} disabled={empty} onClick={() => void copy()}>{state === "done" ? <Check /> : state === "failed" ? <X /> : <Copy />}</Button>;
}

function Footer({ editor, title }: { editor: Editor; title: string }) {
  const text = useEditorState({ editor, selector: ({ editor: e }) => e.getText({ blockSeparator: "\n" }) });
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const save = (kind: "md" | "txt" | "html") => {
    const body = kind === "md" ? editor.getMarkdown() : kind === "txt" ? text : `<!doctype html><meta charset="utf-8"><title>${title.replace(/[&<]/g, (x) => (x === "&" ? "&amp;" : "&lt;"))}</title>\n${editor.getHTML()}`;
    saveFile(new Blob([body], { type: kind === "md" ? "text/markdown" : kind === "txt" ? "text/plain" : "text/html" }), `${safeName(title)}.${kind}`);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 border-t py-1.5 pr-1.5 pl-4">
      <p className="font-mono text-sm text-soft">{plural(words, "word")}, {plural(text.length, "character")}</p>
      <div className="flex gap-1">
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild><Button variant="ghost" disabled={!words}><Download />Save as</Button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-52 rounded-[6px] border border-line-strong bg-panel p-1 text-ink shadow-lg">
            {([["txt", "Plain text"], ["md", "Markdown"], ["html", "Web page, with formatting"]] as const).map(([k, l]) => <DropdownMenu.Item key={k} onSelect={() => save(k)} className="flex min-h-11 cursor-pointer items-center rounded-[4px] px-3 outline-none data-[highlighted]:bg-raised">{l}</DropdownMenu.Item>)}
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </div>
  );
}
