import { useMemo } from "react";
import { qrPath } from "@/lib/qr";
import { cn } from "@/utils/cn";

export function Qr({ text, label, className, ecc }: { text: string; label: string; className?: string; ecc?: "L" | "M" | "Q" | "H" }) {
  const q = useMemo(() => qrPath(text, ecc), [text, ecc]);
  return (
    <svg viewBox={`0 0 ${q.size} ${q.size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={cn("block w-full bg-white", className)}>
      <path d={q.d} fill="#111613" />
    </svg>
  );
}
