"use client";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useEffect, useMemo, useState } from "react";
import { TOOLS } from "@/config/tools";
import { cn } from "@/utils/cn";

const PAGES = [
  { href: "/", name: "Home", hint: "Drop files", words: "start drop" },
  { href: "/drop/", name: "Share files", hint: "Send and receive", words: "code upload connect device pair transfer send receive qr phone share" },
  { href: "/tools/", name: "All tools", hint: "Browse", words: "list" },
  { href: "/privacy/", name: "Privacy", hint: "What leaves your device", words: "security offline proof" },
];

export function searchItems(query: string) {
  const all = [...PAGES.map((p) => ({ ...p })), ...TOOLS.map((t) => ({ href: `/tools/${t.slug}/`, name: t.name, hint: t.group, words: `${t.words} ${t.blurb}` }))];
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return all
    .filter((i) => terms.every((t) => `${i.name} ${i.hint} ${i.words}`.toLowerCase().includes(t)))
    .sort((a, b) => Number(b.name.toLowerCase().includes(terms[0] ?? "")) - Number(a.name.toLowerCase().includes(terms[0] ?? "")));
}

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const items = useMemo(() => searchItems(query), [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const go = (href?: string) => {
    if (!href) return;
    setOpen(false);
    router.push(href);
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setQuery(""); setActive(0); }}>
      <Dialog.Trigger className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-[6px] px-3 text-[15px] text-soft hover:bg-raised hover:text-ink sm:border sm:border-line-strong" aria-label="Search tools">
        <Search className="size-[18px]" />
        <span className="hidden sm:inline">Search</span>
        <kbd className="hidden font-mono text-[13px] md:inline">⌘K</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content aria-describedby={undefined} className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(600px,calc(100vw-32px))] -translate-x-1/2 flex-col overflow-hidden rounded-[8px] border border-line-strong bg-panel shadow-2xl">
          <Dialog.Title className="sr-only">Search tools and pages</Dialog.Title>
          <input
            autoFocus value={query} placeholder="What do you need to do?" role="combobox" aria-expanded aria-controls="cmd-list" aria-label="Search"
            aria-activedescendant={items[active] ? `cmd-${active}` : undefined}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const next = items.length ? (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length : 0;
                setActive(next);
                document.getElementById(`cmd-${next}`)?.scrollIntoView({ block: "nearest" });
              } else if (e.key === "Enter") { e.preventDefault(); go(items[active]?.href); }
            }}
            className="h-15 shrink-0 border-b bg-transparent px-5 text-lg outline-none placeholder:text-soft"
          />
          <div id="cmd-list" role="listbox" aria-label="Results" className="overflow-y-auto p-2">
            {items.map((i, n) => (
              <div key={i.href} id={`cmd-${n}`} role="option" aria-selected={n === active} onClick={() => go(i.href)} onPointerMove={() => setActive(n)}
                className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-[5px] px-3", n === active && "bg-raised")}>
                <span>{i.name}</span><span className="text-sm text-soft">{i.hint}</span>
              </div>
            ))}
            {!items.length && <p className="px-3 py-6 text-soft">Nothing matches “{query}”. Try “photo”, “pdf” or “password”.</p>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
