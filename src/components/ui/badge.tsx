import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "neutral" | "info" | "success" | "warning" | "danger";
}

const BADGE_CLASSES: Record<NonNullable<BadgeProps["variant"]>, string> = {
  neutral: "bg-zinc-100 text-zinc-900 border-zinc-900",
  info: "bg-[#DBEAFE] text-[#00529B] border-zinc-900",
  success: "bg-[#D1FAE5] text-emerald-950 border-zinc-900",
  warning: "bg-[#FFD100] text-zinc-900 border-zinc-900",
  danger: "bg-[#FFE4E6] text-[#B91C1C] border-zinc-900",
};

export function Badge({
  className,
  variant = "neutral",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border-[1.5px] px-2.5 py-0.5 text-xs font-bold",
        BADGE_CLASSES[variant],
        className
      )}
      {...props}
    />
  );
}
