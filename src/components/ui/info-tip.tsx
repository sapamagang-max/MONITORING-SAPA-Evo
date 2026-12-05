"use client";

import { HelpCircle } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface InfoTipProps {
  label: string;
  explanation: string;
  className?: string;
}

export function InfoTip({ label, explanation, className }: InfoTipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className={cn("relative inline-flex items-center gap-1", className)}>
      <span>{label}</span>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onBlur={() => setOpen(false)}
        aria-label={`Penjelasan ${label}`}
        title={explanation}
        className="inline-flex h-4 w-4 items-center justify-center rounded border border-zinc-900 bg-[#FFD100] text-zinc-900 transition-colors hover:bg-[#F2C600] cursor-pointer"
      >
        <HelpCircle className="h-3 w-3" />
      </button>
      {open ? (
        <span className="absolute left-0 top-6 z-40 w-60 rounded-lg border-2 border-zinc-900 bg-white p-2 text-[11px] font-semibold leading-snug text-zinc-900 shadow-[3px_3px_0px_#18181B]">
          {explanation}
        </span>
      ) : null}
    </span>
  );
}
