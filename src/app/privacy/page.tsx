import type { Metadata } from "next";
import { INTRODUCER } from "@/config/introducer";
import { InstallButton } from "@/features/privacy/install-button";
import { ProofPanel, SaveOffline } from "@/features/privacy/proof-panel";

export const metadata: Metadata = { title: "Privacy", description: "What FluxDrop connects to, what it stores, and how to check for yourself." };

const FACTS = [
  ["Using a tool", "Tools open files inside this page and make the result there. They don’t upload your files."],
  ...(INTRODUCER ? [["Sharing with a code", "Send files uploads them, encrypted, to Cloudflare storage run for FluxDrop. They’re deleted after 24 hours, or when you choose Delete now. Without a password, the key is kept beside them, so whoever runs the service could open them. With a password, only someone who knows it can, and their names are hidden too. A scrambled form of your internet address is kept with the files to stop one person filling the storage."],
    ["Writing in a live note", "A note you Sync gets a code and is kept on Cloudflare so everyone sees each change, along with the name you type and where your cursor is. Anyone with the code can read and change it, and so could whoever runs the service. It’s deleted 24 hours after the last change, or when the person who started it ends it. Everyone who joined keeps their own copy. Other notes stay on this device."]] : []),
  ["Sending to a nearby device", "Files go straight from one browser to the other, encrypted. Each device can see the other’s network address, as any two connected devices can."],
  ...(INTRODUCER ? [["Connecting nearby with six digits", "A small service on Cloudflare introduces the two devices, and Cloudflare tells each one its public address. It sees both internet addresses, the time and the connection details, and passes them on without keeping them. It never gets your files, their names or your messages. QR codes don’t use it."]] : []),
  ["What stays on this device", "Your light or dark choice, notes you write, a saved copy of FluxDrop for offline use, and files you receive until you save them or close the tab. Clearing site data removes all of it."],
  ["What the web host sees", "Like any website, the company hosting these pages can see that your browser asked for them, along with your IP address. It can’t see your files or which ones you used."],
  ["What isn’t here", "No accounts, no analytics, no ads, no cookies and no code loaded from other companies."],
];

export default function PrivacyPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pt-4 pb-20 sm:px-6 sm:pt-8">
      <h1 className="max-w-[16ch] text-[44px] leading-[1.02] font-semibold sm:text-[64px]">Nothing to trust. Check it.</h1>
      <p className="mt-4 mb-10 max-w-[62ch] text-lg text-soft">These numbers come from your browser, not from us. {INTRODUCER ? "Your browser is also told to refuse connections to any other site, apart from the one that handles files and notes you share with a code." : "Your browser is also told to refuse connections to any other site from this one."}</p>
      <ProofPanel />
      <section className="mt-16 grid gap-6 md:grid-cols-[1fr_1.6fr]">
        <h2 className="text-[28px] leading-tight font-semibold">Use it in airplane mode</h2>
        <div>
          <p className="mb-5 max-w-[62ch] text-lg text-soft">Pages are saved the first time you visit. Some tools need an extra part, saved when you first use them. Get them all now to be ready anywhere.</p>
          <SaveOffline />
          <InstallButton />
        </div>
      </section>
      <section className="mt-16">
        <h2 className="mb-4 text-[28px] font-semibold">In plain words</h2>
        <dl className="border-t border-line-strong">
          {FACTS.map(([k, v]) => <div key={k} className="grid gap-x-10 gap-y-1 border-b py-5 md:grid-cols-[1fr_1.6fr]"><dt className="text-lg font-medium">{k}</dt><dd className="max-w-[62ch] text-soft">{v}</dd></div>)}
        </dl>
      </section>
    </main>
  );
}
