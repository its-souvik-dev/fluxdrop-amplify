import type { Metadata } from "next";
import { SharePage } from "@/features/share/share-page";

export const metadata: Metadata = { title: "Share files", description: "Send files and text to another phone or computer. No account needed." };

export default function Page() {
  return <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pt-4 pb-20 sm:px-6 sm:pt-8"><SharePage /></main>;
}
