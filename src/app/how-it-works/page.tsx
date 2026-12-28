import type { Metadata } from "next";
import Link from "next/link";
import { INTRODUCER } from "@/config/introducer";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "How it works", description: "How FluxDrop sends files straight between devices, step by step." };

const PAIR = [
  ["One device shows a code", "It holds that device’s address on your network and a fingerprint of its encryption key. No server is asked for it."],
  ["The other scans it and shows one back", "Both sides need to know about each other. Most sites pass the second half through their server. FluxDrop passes it through your camera."],
  ["They connect directly", "The browsers check each other’s fingerprint and open an encrypted link. The same three words appear on both screens."],
  ["Everything travels on that link", "Files, text, shared notes and your screen all go straight across. Nothing starts to arrive until you accept it."],
];
const CODE = [
  ["You add files and get a code", "Your browser encrypts them first, then uploads up to 1 GB. You can close the page once the code appears."],
  ["They type it, from anywhere", "It works on any network for 24 hours. They see the file names before downloading."],
  ["A password makes it private", "Six digits can be guessed. With a password, the files can’t be opened without it, even by whoever runs the storage."],
];
const WHY = [
  ["No size limit when sending directly", "Files are written to storage as they arrive, so the limit is the free space on the receiving device."],
  INTRODUCER ? ["Six digits when you need them", "A short code only works if a server looks it up. If you choose one, Cloudflare introduces the two devices and then steps aside. You compare three words on both screens before anything is shared."] : ["No six-digit codes", "A short code only works if a server remembers what it stands for. A QR code can hold everything itself."],
  ["Nothing to clean up", "A direct transfer leaves no copy on a server to expire, leak or be asked for."],
];

export default function HowPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pt-4 pb-20 sm:px-6 sm:pt-8">
      <h1 className="max-w-[16ch] text-[44px] leading-[1.02] font-semibold sm:text-[64px]">{INTRODUCER ? "Send now, or connect directly." : "Two codes, then a straight line."}</h1>
      {INTRODUCER && (
        <section className="mt-12">
          <h2 className="mb-4 text-[28px] font-semibold">With a six-digit code</h2>
          <dl className="border-t border-line-strong">{CODE.map(([k, v]) => <div key={k} className="grid gap-x-10 gap-y-1 border-b py-5 md:grid-cols-[1fr_1.6fr]"><dt className="text-lg font-medium">{k}</dt><dd className="max-w-[62ch] text-soft">{v}</dd></div>)}</dl>
          <Button asChild size="lg" className="mt-8"><Link href="/drop/">Send files</Link></Button>
          <h2 className="mt-16 text-[28px] font-semibold">Directly to a nearby device</h2>
        </section>
      )}
      <ol className={INTRODUCER ? "mt-4 border-t border-line-strong" : "mt-12 border-t border-line-strong"}>
        {PAIR.map(([k, v], i) => <li key={k} className="grid gap-x-10 gap-y-1 border-b py-6 md:grid-cols-[60px_1fr_1.6fr]"><span className="font-display text-[28px] leading-none font-semibold" aria-hidden="true">{i + 1}</span><h2 className="text-xl font-semibold">{k}</h2><p className="max-w-[62ch] text-soft">{v}</p></li>)}
      </ol>
      <Button asChild size="lg" className="mt-8"><Link href="/drop/#nearby">Connect a device</Link></Button>
      <section className="mt-16">
        <h2 className="mb-4 text-[28px] font-semibold">Why do it this way</h2>
        <dl className="border-t border-line-strong">{WHY.map(([k, v]) => <div key={k} className="grid gap-x-10 gap-y-1 border-b py-5 md:grid-cols-[1fr_1.6fr]"><dt className="text-lg font-medium">{k}</dt><dd className="max-w-[62ch] text-soft">{v}</dd></div>)}</dl>
        <p className="mt-6 max-w-[62ch] text-soft">The trade-off is that both devices must have FluxDrop open and, with QR codes, be on the same Wi-Fi or hotspot. <Link href="/about/" className="text-ink underline underline-offset-4">See what else it can’t do</Link>.</p>
      </section>
    </main>
  );
}
