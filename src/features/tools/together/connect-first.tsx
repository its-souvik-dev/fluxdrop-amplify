"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useTransfer } from "@/stores/transfer";

export function ConnectButton({ back, children }: { back: string; children: string }) {
  const router = useRouter();
  return <Button size="lg" onClick={() => { useTransfer.setState({ next: back }); router.push("/drop/#nearby"); }}>{children}</Button>;
}
