import type { Metadata } from "next";
import { DropPage } from "@/features/transfer/drop-page";

export const metadata: Metadata = { title: "Connect a device", description: "Send files and text straight to a nearby phone or computer. Pair with QR codes, no account needed." };

export default function Page() {
  return <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pt-4 pb-20 sm:px-6 sm:pt-8"><DropPage /></main>;
}
