"use client";

import { Users } from "lucide-react";
import { InfoTip } from "@/components/ui/info-tip";
import type { PicRecapItem } from "@/types/database";
import { cn } from "@/lib/utils";

interface PicRecapBarProps {
  recap: PicRecapItem[];
  selectedPic: string;
  onSelectPic: (pic: string) => void;
  loading?: boolean;
}

export function PicRecapBar({
  recap,
  selectedPic,
  onSelectPic,
  loading = false,
}: PicRecapBarProps) {
  const grandTotal = recap.reduce((sum, item) => sum + item.total_tiket, 0);
  const grandPending = recap.reduce((sum, item) => sum + item.pending_tiket, 0);
  const grandSelesai = recap.reduce((sum, item) => sum + item.selesai_tiket, 0);

  return (
    <section aria-label="Rekapitulasi Antrean Per PIC" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-extrabold text-zinc-900">
          <Users className="h-4 w-4 text-[#00529B]" />
          <InfoTip
            label="Kartu Rekap PIC"
            explanation="Klik salah satu kartu nama PIC untuk langsung menyaring tabel ke pesanan PIC tersebut. Klik sekali lagi untuk menampilkan semua."
          />
        </div>
        {selectedPic !== "ALL" ? (
          <button
            type="button"
            onClick={() => onSelectPic("ALL")}
            className="text-xs font-extrabold text-[#E31E24] hover:underline cursor-pointer"
          >
            Tampilkan Semua PIC &times;
          </button>
        ) : null}
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2">
        <button
          type="button"
          disabled={loading}
          onClick={() => onSelectPic("ALL")}
          className={cn(
            "min-w-[165px] shrink-0 rounded-2xl border-2 border-zinc-900 p-3.5 text-left shadow-[3px_3px_0px_#18181B] transition-all cursor-pointer",
            selectedPic === "ALL"
              ? "bg-[#FFD100]"
              : "bg-white hover:bg-[#FFF8D6]"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wide text-zinc-900">
              Semua PIC
            </span>
            <span className="rounded-full border border-zinc-900 bg-white px-2 py-0.5 text-[11px] font-bold text-zinc-800">
              {grandTotal.toLocaleString("id-ID")}
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <div>
              <span className="block text-[11px] font-bold text-zinc-600">
                Pending
              </span>
              <span
                className={cn(
                  "text-xl font-black",
                  grandPending > 0 ? "text-[#E31E24]" : "text-emerald-800"
                )}
              >
                {grandPending.toLocaleString("id-ID")}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-[11px] font-bold text-zinc-600">
                Selesai
              </span>
              <span className="text-sm font-extrabold text-emerald-800">
                {grandSelesai.toLocaleString("id-ID")}
              </span>
            </div>
          </div>
        </button>

        {recap.map((item) => {
          const isSelected =
            selectedPic !== "ALL" &&
            selectedPic.trim().toUpperCase() === item.pic.trim().toUpperCase();
          const isUnmapped = item.pic === "Belum Dipetakan";

          return (
            <button
              key={item.pic}
              type="button"
              disabled={loading}
              onClick={() => onSelectPic(isSelected ? "ALL" : item.pic)}
              className={cn(
                "min-w-[175px] shrink-0 rounded-2xl border-2 border-zinc-900 p-3.5 text-left shadow-[3px_3px_0px_#18181B] transition-all cursor-pointer",
                isSelected
                  ? "bg-[#FFD100]"
                  : isUnmapped
                    ? "bg-[#FFE4E6] hover:bg-[#FECDD3]"
                    : "bg-white hover:bg-[#FFF8D6]"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="truncate text-xs font-black uppercase tracking-wide text-zinc-900"
                  title={item.pic}
                >
                  {item.pic}
                </span>
                <span className="shrink-0 rounded-full border border-zinc-900 bg-white px-2 py-0.5 text-[11px] font-bold text-zinc-800">
                  {item.total_tiket.toLocaleString("id-ID")}
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between">
                <div>
                  <span className="block text-[11px] font-bold text-zinc-600">
                    Pending
                  </span>
                  <span
                    className={cn(
                      "text-xl font-black",
                      item.pending_tiket > 0
                        ? "text-[#E31E24]"
                        : "text-emerald-800"
                    )}
                  >
                    {item.pending_tiket.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[11px] font-bold text-zinc-600">
                    Selesai
                  </span>
                  <span className="text-sm font-extrabold text-emerald-800">
                    {item.selesai_tiket.toLocaleString("id-ID")}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
