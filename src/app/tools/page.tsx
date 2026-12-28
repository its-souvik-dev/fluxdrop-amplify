import type { Metadata } from "next";
import { ToolFinder } from "@/features/tools/tool-finder";

export const metadata: Metadata = { title: "All tools", description: "File, privacy and developer tools that run in your browser." };

export default function ToolsPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pt-4 pb-20 sm:px-6 sm:pt-8">
      <h1 className="text-[44px] leading-tight font-semibold sm:text-[60px]">Tools</h1>
      <ToolFinder />
    </main>
  );
}
