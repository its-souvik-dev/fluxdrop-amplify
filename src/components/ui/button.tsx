import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/utils/cn";

const styles = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[6px] px-4 text-[15px] font-medium transition-colors disabled:opacity-45 [&_svg]:size-[18px] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        main: "bg-main text-on-main hover:not-disabled:opacity-90",
        outline: "border border-line-strong bg-transparent hover:not-disabled:bg-raised",
        quiet: "bg-raised hover:not-disabled:bg-line",
        ghost: "hover:not-disabled:bg-raised",
        /** For use on a lime field, where the theme colours don't apply. */
        ink: "bg-[#111613] text-[#f4f5f0] hover:not-disabled:bg-[#2a322d]",
      },
      size: { md: "", lg: "min-h-13 px-6 text-base", icon: "w-11 px-0" },
    },
    defaultVariants: { variant: "main", size: "md" },
  },
);

type Props = ComponentProps<"button"> & VariantProps<typeof styles> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, type, ...props }: Props) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp type={asChild ? undefined : (type ?? "button")} className={cn(styles({ variant, size }), className)} {...props} />;
}
