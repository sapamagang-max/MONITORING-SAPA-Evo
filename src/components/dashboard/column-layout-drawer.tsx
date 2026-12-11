"use client";

import { useEffect } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  RotateCcw,
  X,
} from "lucide-react";
import {
  DEFAULT_HO_SHEET_LAYOUT,
  HO_SHEET_COLUMN_MAP,
  HO_SHEET_COLUMNS,
  type HoSheetColumnId,
  type HoSheetDensity,
  type HoSheetLayoutPrefs,
} from "@/lib/monitoring-sheet-layout";

interface ColumnLayoutDrawerProps {
  open: boolean;
  userName: string;
  prefs: HoSheetLayoutPrefs;
  syncStatus: "idle" | "saving" | "saved";
  onChangePrefs: (
    updater: (prev: HoSheetLayoutPrefs) => HoSheetLayoutPrefs
  ) => void;
  onClose: () => void;
}

export function ColumnLayoutDrawer({
  open,
  userName,
  prefs,
  syncStatus,
  onChangePrefs,
  onClose,
}: ColumnLayoutDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function toggleColumn(colId: HoSheetColumnId) {
    onChangePrefs((prev) => {
      const hidden = new Set(prev.hidden);
      if (hidden.has(colId)) {
        hidden.delete(colId);
      } else {
        const visibleCount = prev.order.length - hidden.size;
        if (visibleCount <= 2) return prev;
        hidden.add(colId);
      }
      return { ...prev, hidden: Array.from(hidden) };
    });
  }

  function moveColumn(colId: HoSheetColumnId, dir: -1 | 1) {
    onChangePrefs((prev) => {
      const next = [...prev.order];
      const idx = next.indexOf(colId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, order: next };
    });
  }

  function showAllColumns() {
    onChangePrefs((prev) => ({ ...prev, hidden: [] }));
  }

  const visibleCount = prefs.order.length - prefs.hidden.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Atur Kolom dan Sel Spreadsheet Monitoring"
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/45 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l-2 border-zinc-900 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b-2 border-zinc-900 bg-[#FFFDF5] px-4 py-3.5">
          <div>
            <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
              Atur Kolom &amp; Sel Spreadsheet
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-bold text-zinc-600">
              {syncStatus === "saving" ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-[#00529B]" />
                  <span>Menyimpan ke akun {userName}...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-700" />
                  <span>Tersimpan otomatis ke akun {userName}</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan kolom"
            className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-800 hover:bg-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* 1. Kepadatan Baris */}
          <div>
            <p className="text-[11px] font-black uppercase tracking-wide text-zinc-500">
              Kepadatan Baris Sel
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "compact", label: "Rapat" },
                  { id: "normal", label: "Normal" },
                  { id: "comfortable", label: "Lega" },
                ] as Array<{ id: HoSheetDensity; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onChangePrefs((prev) => ({ ...prev, density: opt.id }))
                  }
                  className={`h-9 rounded-lg border-2 text-xs font-black transition ${
                    prefs.density === opt.id
                      ? "border-zinc-900 bg-[#00529B] text-white"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Freeze Kolom Kiri */}
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-zinc-500">
              <Lock className="h-3.5 w-3.5" />
              <span>Bekukan Kolom Kiri (Freeze)</span>
            </p>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {([0, 1, 2, 3] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() =>
                    onChangePrefs((prev) => ({ ...prev, freezeCount: cnt }))
                  }
                  className={`h-9 rounded-lg border-2 text-xs font-black transition ${
                    prefs.freezeCount === cnt
                      ? "border-zinc-900 bg-[#00529B] text-white"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-900"
                  }`}
                >
                  {cnt === 0 ? "Off" : `${cnt} Kolom`}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Wrap Text */}
          <div className="flex items-center justify-between rounded-xl border-2 border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
            <div>
              <p className="text-xs font-black text-zinc-900">
                Bungkus Teks (Wrap Text)
              </p>
              <p className="text-[11px] font-medium text-zinc-500">
                Teks panjang otomatis turun ke baris baru di dalam sel.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.wrapText}
              onClick={() =>
                onChangePrefs((prev) => ({ ...prev, wrapText: !prev.wrapText }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                prefs.wrapText ? "bg-emerald-600" : "bg-zinc-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                  prefs.wrapText ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* 4. Tampilkan/Sembunyikan & Urutan Kolom */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-black uppercase tracking-wide text-zinc-500">
                Kolom Aktif ({visibleCount}/{HO_SHEET_COLUMNS.length})
              </p>
              <button
                type="button"
                onClick={showAllColumns}
                className="text-[11px] font-extrabold text-[#00529B] hover:underline"
              >
                Tampilkan Semua
              </button>
            </div>

            <div className="mt-2 space-y-1.5">
              {prefs.order.map((colId, idx) => {
                const colDef = HO_SHEET_COLUMN_MAP[colId];
                const isVisible = !prefs.hidden.includes(colId);
                const customW = prefs.widths[colId];

                return (
                  <div
                    key={colId}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                      isVisible
                        ? "border-zinc-300 bg-white"
                        : "border-dashed border-zinc-200 bg-zinc-50 opacity-70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleColumn(colId)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {isVisible ? (
                        <Eye className="h-4 w-4 shrink-0 text-emerald-700" />
                      ) : (
                        <EyeOff className="h-4 w-4 shrink-0 text-zinc-400" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-zinc-900">
                          {colDef.label}
                        </p>
                        <p className="text-[10px] font-semibold text-zinc-500">
                          {colDef.group} • {customW ?? colDef.defaultWidth}px
                          {colDef.editable ? " • Inline Edit" : ""}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveColumn(colId, -1)}
                        aria-label={`Geser ${colDef.label} ke atas`}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === prefs.order.length - 1}
                        onClick={() => moveColumn(colId, 1)}
                        aria-label={`Geser ${colDef.label} ke bawah`}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t-2 border-zinc-900 bg-zinc-50 px-4 py-3">
          <button
            type="button"
            onClick={() => onChangePrefs(() => DEFAULT_HO_SHEET_LAYOUT)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-white px-3 text-xs font-black text-zinc-800 hover:bg-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg border-2 border-zinc-900 bg-[#00529B] px-4 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#003F7A]"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
