"use client";
import { RadioGroup, Slider as RSlider, Switch as RSwitch } from "radix-ui";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/utils/cn";

export function Segmented<T extends string>({ label, value, onChange, options, hideLabel }: {
  label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <div id={id} className={hideLabel ? "sr-only" : "mb-2 text-[15px] font-medium"}>{label}</div>
      <RadioGroup.Root aria-labelledby={id} value={value} onValueChange={(v) => onChange(v as T)} className="flex flex-wrap gap-1 rounded-[8px] bg-raised p-1">
        {options.map((o) => (
          <RadioGroup.Item key={o.value} value={o.value} className="min-h-10 flex-1 rounded-[5px] px-3 text-[15px] whitespace-nowrap text-soft hover:text-ink data-[state=checked]:bg-panel data-[state=checked]:font-medium data-[state=checked]:text-ink data-[state=checked]:shadow-[0_0_0_1px_var(--line-strong)]">
            {o.label}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}

export function Slider({ label, value, onChange, min, max, step = 1, format }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format?: (v: number) => string;
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-[15px]">
        <span className="font-medium">{label}</span>
        <span className="font-mono text-sm text-soft">{format ? format(value) : value}</span>
      </div>
      <RSlider.Root value={[value]} onValueChange={([v]) => onChange(v!)} min={min} max={max} step={step} className="relative flex h-11 touch-none items-center">
        <RSlider.Track className="relative h-1.5 grow bg-line">
          <RSlider.Range className="absolute h-full bg-ink" />
        </RSlider.Track>
        <RSlider.Thumb aria-label={label} className="block size-6 rounded-[5px] border-2 border-ink bg-bg" />
      </RSlider.Root>
    </div>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-start justify-between gap-4 py-2">
      <label htmlFor={id} className="text-[15px]">
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-sm text-soft">{hint}</span>}
      </label>
      <RSwitch.Root id={id} checked={checked} onCheckedChange={onChange} className="relative mt-0.5 h-7 w-12 shrink-0 rounded-[7px] border border-line-strong bg-raised data-[state=checked]:border-ink data-[state=checked]:bg-ink">
        <RSwitch.Thumb className="block size-5 translate-x-[3px] rounded-[4px] bg-ink transition-transform data-[state=checked]:translate-x-[23px] data-[state=checked]:bg-bg" />
      </RSwitch.Root>
    </div>
  );
}

const box = "w-full rounded-[6px] border border-line-strong bg-panel px-3 text-base text-ink placeholder:text-soft disabled:opacity-50";

export function Input({ label, hint, className, ...props }: ComponentProps<"input"> & { label: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[15px] font-medium">{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-h` : undefined} className={cn(box, "h-11", className)} {...props} />
      {hint && <p id={`${id}-h`} className="mt-1.5 text-sm text-soft">{hint}</p>}
    </div>
  );
}

export function TextArea({ label, className, ...props }: ComponentProps<"textarea"> & { label: string }) {
  const id = useId();
  return (
    <div className="flex h-full flex-col">
      <label htmlFor={id} className="mb-2 block text-[15px] font-medium">{label}</label>
      <textarea id={id} className={cn(box, "min-h-40 grow resize-y py-3 leading-relaxed", className)} {...props} />
    </div>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="bar h-2.5">
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Notice({ tone = "plain", children }: { tone?: "plain" | "error"; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-[6px] border px-4 py-3 text-[15px]", tone === "error" ? "border-danger text-danger" : "border-line-strong bg-panel")}>
      {children}
    </div>
  );
}
