import type { ReactNode } from "react";

/** Work on the left, controls on the right. Straight grid, one main action. */
export function Workbench({ children, controls }: { children: ReactNode; controls?: ReactNode }) {
  if (!controls) return <div>{children}</div>;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
      <div className="min-w-0">{children}</div>
      <div className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">{controls}</div>
    </div>
  );
}
