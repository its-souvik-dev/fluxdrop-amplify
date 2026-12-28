export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 152 137" width="24" height="22" className={className} aria-hidden="true" fill="currentColor">
      <path d="M21 0H152L116 40H66L39 70H0Z" />
      <path d="M64 57H131L61 137H11L49 94H19Z" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <Mark className="h-[22px] w-auto dark:text-lime" />
      <span className="font-display text-[21px] font-bold tracking-[-0.055em]">fluxdrop</span>
    </span>
  );
}
