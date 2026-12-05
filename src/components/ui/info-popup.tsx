"use client";

import { useEffect, useState } from "react";
import { HelpCircle, Info, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface InfoPopupItem {
  title: string;
  description: string;
}

export interface InfoPopupContent {
  title: string;
  subtitle?: string;
  summary: string;
  items?: InfoPopupItem[];
  tip?: string;
}

interface InfoPopupProps {
  content: InfoPopupContent;
  buttonLabel?: string;
  variant?: "pill" | "icon";
  className?: string;
}

export function InfoPopup({
  content,
  buttonLabel = "Info & Panduan",
  variant = "pill",
  className,
}: InfoPopupProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={content.title}
          title={content.title}
          className={cn(
            "inline-flex h-8 w-8 items-center justify-center rounded-xl border-2 border-zinc-900 bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B] transition-all hover:bg-[#F2C600] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer",
            className
          )}
        >
          <Info className="h-4 w-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3 text-xs font-extrabold text-zinc-900 shadow-[2px_2px_0px_#18181B] transition-all hover:bg-[#F2C600] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer",
            className
          )}
        >
          <HelpCircle className="h-4 w-4" />
          <span>{buttonLabel}</span>
        </button>
      )}

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
          <div
            className="fixed inset-0"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label={content.title}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border-2 border-zinc-900 bg-[#FFFDF5] shadow-[6px_6px_0px_#18181B]"
          >
            <div className="flex items-start justify-between gap-3 border-b-2 border-zinc-900 bg-[#FFD100] px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-white text-[#00529B]">
                  <Info className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-900">
                    {content.title}
                  </h3>
                  {content.subtitle ? (
                    <p className="mt-0.5 text-xs font-semibold text-zinc-800">
                      {content.subtitle}
                    </p>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup informasi"
                className="rounded-lg border-2 border-zinc-900 bg-white p-1.5 text-zinc-900 hover:bg-[#FFE4E6] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4 text-sm text-zinc-800">
              <p className="leading-relaxed font-medium">{content.summary}</p>

              {content.items && content.items.length > 0 ? (
                <div className="space-y-2.5">
                  {content.items.map((item, idx) => (
                    <div
                      key={item.title}
                      className="rounded-xl border-2 border-zinc-900 bg-white p-3 shadow-[2px_2px_0px_#18181B]"
                    >
                      <p className="text-xs font-extrabold text-zinc-900">
                        {idx + 1}. {item.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}

              {content.tip ? (
                <div className="flex items-start gap-2 rounded-xl border-2 border-zinc-900 bg-[#DBEAFE] p-3 text-xs text-zinc-900">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#00529B]" />
                  <p className="font-semibold leading-relaxed">{content.tip}</p>
                </div>
              ) : null}
            </div>

            <div className="flex justify-end border-t-2 border-zinc-900 bg-white px-5 py-3">
              <Button size="sm" onClick={() => setOpen(false)}>
                Saya Mengerti
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
