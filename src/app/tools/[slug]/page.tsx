import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { toolBySlug, TOOLS } from "@/config/tools";
import { ToolView } from "@/features/tools/tool-view";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => TOOLS.map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tool = toolBySlug((await params).slug);
  return tool ? { title: tool.name, description: `${tool.blurb} Works in your browser${tool.group === "Together" ? "" : ", with no uploads"} and no account.` } : {};
}

export default async function ToolPage({ params }: Props) {
  const tool = toolBySlug((await params).slug);
  if (!tool) notFound();
  const related = TOOLS.filter((t) => t.group === tool.group && t.slug !== tool.slug);
  return (
    <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pt-4 pb-20 sm:px-6 sm:pt-8">
      <h1 className="text-[34px] leading-tight font-semibold sm:text-[44px]">{tool.name}</h1>
      <p className="mt-2 mb-8 max-w-[60ch] text-lg text-soft">{tool.blurb}</p>
      <ToolView slug={tool.slug} />
      <nav aria-label="Related tools" className="mt-16 flex flex-wrap items-center gap-x-6 border-t pt-4 text-[15px]">
        <span className="text-soft">More {tool.group === "PDF" ? "PDF" : tool.group.toLowerCase()} tools</span>
        {related.map((t) => <Link key={t.slug} href={`/tools/${t.slug}/`} className="flex min-h-11 items-center underline-offset-4 hover:underline">{t.name}</Link>)}
      </nav>
    </main>
  );
}
