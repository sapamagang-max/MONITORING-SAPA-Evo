import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "yellow";
  size?: "sm" | "md" | "lg";
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "border-2 border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#00407A]",
  yellow:
    "border-2 border-zinc-900 bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#F2C600]",
  secondary:
    "border-2 border-zinc-900 bg-zinc-100 text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-zinc-200",
  outline:
    "border-2 border-zinc-900 bg-white text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFF8D6]",
  ghost:
    "border-2 border-transparent text-zinc-700 hover:border-zinc-900 hover:bg-zinc-100",
  danger:
    "border-2 border-zinc-900 bg-[#E31E24] text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#C4161C]",
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-base",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00529B] disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
