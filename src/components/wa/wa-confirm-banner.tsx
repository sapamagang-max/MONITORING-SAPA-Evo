"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, ShieldAlert, XCircle } from "lucide-react";
import {
  confirmWaContactStatus,
  type PendingWaConfirmation,
} from "@/lib/wa/contact-audit";

interface WaConfirmBannerProps {
  pending: PendingWaConfirmation | null;
  onConfirmed: (pending: PendingWaConfirmation) => void;
  onCancelled: (pending: PendingWaConfirmation) => void;
}

export function WaConfirmBanner({
  pending,
  onConfirmed,
  onCancelled,
}: WaConfirmBannerProps) {
  const [submitting, setSubmitting] = useState<"CONFIRM" | "CANCEL" | null>(null);

  if (!pending) return null;

  async function handleAction(status: "CONFIRMED_SENT" | "CANCELLED") {
    if (!pending) return;
    setSubmitting(status === "CONFIRMED_SENT" ? "CONFIRM" : "CANCEL");
    try {
      await confirmWaContactStatus(pending.logId, status);
      if (status === "CONFIRMED_SENT") {
        onConfirmed(pending);
      } else {
        onCancelled(pending);
      }
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] p-3 shadow-[3px_3px_0px_#18181B]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
          <div className="min-w-0">
            <p className="text-xs font-black text-zinc-900">
              Konfirmasi Kirim WhatsApp ke {pending.targetRole} {pending.targetName}
            </p>
            <p className="text-[11px] font-semibold text-zinc-700">
              Status <span className="font-black text-amber-800">BELUM dihitung &ldquo;Sudah Dihubungi&rdquo;</span> sampai Anda klik konfirmasi setelah benar-benar menekan Kirim di WhatsApp.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleAction("CONFIRMED_SENT")}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#107C41] px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#0B5A30] disabled:opacity-60"
          >
            {submitting === "CONFIRM" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>Ya, Sudah Terkirim</span>
          </button>

          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleAction("CANCELLED")}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold text-zinc-700 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
          >
            {submitting === "CANCEL" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <XCircle className="h-3.5 w-3.5 text-red-600" />
            )}
            <span>Belum Jadi</span>
          </button>
        </div>
      </div>
    </div>
  );
}
