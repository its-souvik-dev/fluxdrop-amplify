import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pt-10 pb-20 sm:px-6">
      <h1 className="text-[44px] leading-tight font-semibold sm:text-[60px]">There’s no page here</h1>
      <p className="mt-3 mb-8 max-w-[50ch] text-lg text-soft">The address may be mistyped, or the page isn’t saved for offline use.</p>
      <div className="flex gap-3"><Button asChild><Link href="/">Go home</Link></Button><Button asChild variant="outline"><Link href="/tools/">See all tools</Link></Button></div>
    </main>
  );
}
