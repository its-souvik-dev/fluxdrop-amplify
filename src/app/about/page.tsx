import type { Metadata } from "next";
import Link from "next/link";
import { INTRODUCER } from "@/config/introducer";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "About", description: "What FluxDrop is, and what it can’t do." };

const LIMITS = [
  INTRODUCER ? ["Codes aren’t for storage", "Files sent with a code are deleted after 24 hours, and can’t be more than 1 GB. To send more, connect directly."] : ["Both devices must be open", "Files move only while FluxDrop is open on each one. There are no links that work later."],
  INTRODUCER ? ["Some networks block direct links", "QR codes need both devices on the same Wi-Fi or hotspot. Six-digit codes work across networks, but some offices and mobile carriers block direct connections, and FluxDrop won’t route your files through a server to get around that."] : ["Same Wi-Fi or hotspot", "Without a server in the middle, devices on different networks can’t find each other."],
  ["Phones need to stay awake", "Locking an iPhone or switching apps pauses the browser and can end a transfer."],
  ["Your device does the work", "Very large photos and PDFs can be slow on older phones."],
];

export default function AboutPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pt-4 pb-20 sm:px-6 sm:pt-8">
      <h1 className="max-w-[18ch] text-[44px] leading-[1.02] font-semibold sm:text-[64px]">Small jobs shouldn’t need a stranger’s server.</h1>
      <p className="mt-6 max-w-[62ch] text-lg leading-relaxed text-soft">FluxDrop is for the file chores that usually mean uploading something private to a site you’ve never heard of. Drop a file, fix it, then save it or pass it to the device next to you.</p>
      <Button asChild size="lg" className="mt-8"><Link href="/">Drop a file</Link></Button>
      <section className="mt-16">
        <h2 className="mb-4 text-[28px] font-semibold">What it can’t do</h2>
        <dl className="border-t border-line-strong">
          {LIMITS.map(([k, v]) => <div key={k} className="grid gap-x-10 gap-y-1 border-b py-5 md:grid-cols-[1fr_1.6fr]"><dt className="text-lg font-medium">{k}</dt><dd className="max-w-[62ch] text-soft">{v}</dd></div>)}
        </dl>
      </section>
      <p className="mt-10 text-sm text-soft">Passphrases use the EFF long word list, by the Electronic Frontier Foundation, under CC BY 3.0 US.</p>
    </main>
  );
}
