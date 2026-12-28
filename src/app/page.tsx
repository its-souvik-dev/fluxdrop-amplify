import { INTRODUCER } from "@/config/introducer";
import Link from "next/link";
import { DropSurface } from "@/components/landing/drop-surface";
import { ToolIndex } from "@/components/landing/tool-index";

export default function Home() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pb-20 sm:px-6">
      <DropSurface />
      <section className="mt-16">
        <h2 className="mb-6 text-[28px] font-semibold">{INTRODUCER ? "Tools for files and text" : "Tools that never upload"}</h2>
        <ToolIndex />
      </section>
      <section className="mt-20 grid gap-6 border-t border-line-strong pt-8 md:grid-cols-[1fr_1.4fr]">
        <h2 className="text-[28px] leading-tight font-semibold">Don’t take our word for it. Turn off your Wi‑Fi.</h2>
        <div className="max-w-[62ch] text-lg leading-relaxed text-soft">
          <p>{INTRODUCER ? "Tools work inside this page. Files and notes only leave it when you share them, and the browser is told to block every other site." : "There is no FluxDrop server to send your files to. The browser is told to block connections to any other site."} The tools keep working in airplane mode.</p>
          <Link href="/privacy/" className="mt-2 inline-flex min-h-11 items-center text-ink underline decoration-2 underline-offset-4">See what this page has connected to</Link>
        </div>
      </section>
    </main>
  );
}
