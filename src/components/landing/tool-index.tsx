import Link from "next/link";
import { TOOL_GROUPS, TOOLS } from "@/config/tools";

export function ToolIndex() {
  return (
    <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {TOOL_GROUPS.map((g) => (
        <section key={g} aria-label={g}>
          <h3 className="border-b border-line-strong pb-2 text-lg font-semibold">{g}</h3>
          <ul>
            {TOOLS.filter((t) => t.group === g).map((t) => (
              <li key={t.slug}><Link href={`/tools/${t.slug}/`} className="flex min-h-11 items-center text-[15px] text-soft hover:text-ink hover:underline hover:decoration-2 hover:underline-offset-4">{t.name}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
