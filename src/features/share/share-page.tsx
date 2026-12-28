"use client";
import { Tabs } from "radix-ui";
import { useEffect, useState } from "react";
import { INTRODUCER } from "@/config/introducer";
import { DropPage } from "@/features/transfer/drop-page";
import { useShare } from "@/stores/share";
import { useTransfer } from "@/stores/transfer";
import { Receive } from "./receive";
import { Send } from "./send";

type Tab = "send" | "receive" | "nearby";
const TABS: { value: Tab; label: string }[] = [{ value: "send", label: "Send files" }, { value: "receive", label: "Receive files" }, { value: "nearby", label: "Nearby" }];

export function SharePage() {
  const [tab, setTab] = useState<Tab | null>(null);
  const phase = useTransfer((s) => s.phase);

  useEffect(() => {
    const read = () => {
      const h = location.hash;
      const code = /^#get=(\d{6})$/.exec(h)?.[1];
      if (code) { history.replaceState(null, "", location.pathname); setTab("receive"); void useShare.getState().look(code); }
      else if (h === "#receive") setTab("receive");
      // A scanned QR code, or a tool that asked for a direct connection.
      else if (h === "#nearby" || h.startsWith("#c=")) setTab("nearby");
      else if (h === "#send") setTab("send");
      else return false;
      return true;
    };
    if (!read()) setTab(["idle", "offering", "connected"].includes(useTransfer.getState().phase) ? "send" : "nearby");
    const on = () => void read();
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);

  if (!INTRODUCER) return <DropPage />;
  if (phase === "connected") return <DropPage />;
  // The address decides which tab opens, and it can only be read in the browser.
  if (!tab) return <div className="min-h-[640px]"><h1 className="text-[34px] leading-tight font-semibold sm:text-[44px]">Share files</h1></div>;
  return (
    <Tabs.Root value={tab} onValueChange={(v) => setTab(v as Tab)}>
      <Tabs.List aria-label="Ways to share" className="mb-8 flex gap-6 overflow-x-auto border-b sm:gap-9">
        {TABS.map((t) => <Tabs.Trigger key={t.value} value={t.value} className="-mb-px min-h-12 border-b-[3px] border-transparent text-lg whitespace-nowrap text-soft hover:text-ink data-[state=active]:border-ink data-[state=active]:font-medium data-[state=active]:text-ink">{t.label}</Tabs.Trigger>)}
      </Tabs.List>
      <Tabs.Content value="send" tabIndex={-1}><Send /></Tabs.Content>
      <Tabs.Content value="receive" tabIndex={-1}><Receive /></Tabs.Content>
      <Tabs.Content value="nearby" tabIndex={-1}><DropPage /></Tabs.Content>
    </Tabs.Root>
  );
}
