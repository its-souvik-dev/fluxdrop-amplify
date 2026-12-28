"use client";
import { Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/hooks/use-theme";
import { useTransfer } from "@/stores/transfer";
import { cn } from "@/utils/cn";
import { CommandMenu } from "./command-menu";
import { Logo } from "./logo";

const NAV = [{ href: "/drop/", label: "Devices" }, { href: "/tools/", label: "Tools" }, { href: "/privacy/", label: "Privacy" }];

export function Header() {
  const path = usePathname();
  const { dark, toggle } = useTheme();
  const connected = useTransfer((s) => s.phase === "connected");
  return (
    <header className="mx-auto flex h-18 w-full max-w-[1320px] items-center justify-between gap-2 px-4 sm:px-6">
      <Link href="/" aria-label="FluxDrop home" className="flex min-h-11 items-center"><Logo /></Link>
      <div className="flex items-center gap-0.5 sm:gap-1">
        <nav aria-label="Main" className="flex">
          {NAV.map((n) => {
            const on = path.startsWith(n.href.slice(0, -1));
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={cn("flex min-h-11 items-center gap-2 rounded-[6px] px-2.5 text-[15px] hover:bg-raised sm:px-3.5", on ? "font-medium" : "text-soft", n.label === "Privacy" && "max-sm:hidden")}>
                {n.label}
                {n.href === "/drop/" && connected && <span className="size-2.5 rounded-[2px] bg-lime ring-1 ring-ink"><span className="sr-only">connected</span></span>}
              </Link>
            );
          })}
        </nav>
        <CommandMenu />
        <Button variant="ghost" size="icon" onClick={toggle} aria-label="Switch between light and dark" suppressHydrationWarning>{dark ? <Sun /> : <Moon />}</Button>
      </div>
    </header>
  );
}
