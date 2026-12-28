import Link from "next/link";
import { SITE } from "@/config/site";

export function Footer() {
  return (
    <footer className="mx-auto mt-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t px-4 py-6 text-[15px] text-soft sm:px-6">
      <p>{SITE.tagline}</p>
      <nav aria-label="Footer" className="flex gap-6">
        <Link className="flex min-h-11 items-center hover:text-ink" href="/how-it-works/">How it works</Link>
        <Link className="flex min-h-11 items-center hover:text-ink" href="/privacy/">Privacy</Link>
        <Link className="flex min-h-11 items-center hover:text-ink" href="/about/">About</Link>
      </nav>
    </footer>
  );
}
