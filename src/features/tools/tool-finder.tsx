"use client";
import Link from "next/link";
import { useState } from "react";
import { Input } from "@/components/ui/controls";
import { TOOL_GROUPS, TOOLS } from "@/config/tools";

export function ToolFinder() {
  const [q, setQ] = useState("");
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = TOOLS.filter((t) => terms.every((x) => `${t.name} ${t.blurb} ${t.words} ${t.group}`.toLowerCase().includes(x)));
  return (
    <>
      <div className="mt-6 mb-10 max-w-[520px]"><Input label="Find a tool" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “photo” or “password”" /></div>
      {TOOL_GROUPS.map((g) => {
        const list = hits.filter((t) => t.group === g);
        if (!list.length) return null;
        return (
          <section key={g} className="grid gap-x-10 border-t border-line-strong pt-4 pb-10 md:grid-cols-[220px_1fr]">
            <h2 className="mb-2 text-2xl font-semibold">{g}</h2>
            <ul>
              {list.map((t) => (
                <li key={t.slug} className="border-b last:border-0">
                  <Link href={`/tools/${t.slug}/`} className="grid min-h-16 items-center gap-x-6 py-3 hover:bg-raised sm:grid-cols-[240px_1fr] sm:px-3">
                    <span className="text-lg font-medium">{t.name}</span><span className="text-soft">{t.blurb}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!hits.length && <p className="text-lg text-soft">No tool matches “{q}”. Try a file type, such as PDF or photo.</p>}
    </>
  );
}
