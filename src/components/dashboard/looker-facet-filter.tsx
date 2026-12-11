"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import type { FacetCountItem } from "@/types/database";

export interface FacetOptionRow {
  value: string;
  label?: string;
  count: number;
}

interface LookerFacetFilterProps {
  /** Label internal / header popover (gaya Looker Studio, mis. "regional", "branch") */
  fieldTitle: string;
  /** Label saat semua aktif (mis. "Regional (Semua)") */
  allLabel: string;
  /** Value tersimpan: "ALL" atau "val1||val2" */
  value: string;
  options: FacetOptionRow[];
  /** Variant tampilan tombol pemicu */
  variant?: "darkBar" | "redBar";
  onChange: (nextValue: string) => void;
}

export function splitMultiFilterValue(raw: string): string[] {
  const s = (raw || "").trim();
  if (!s || s.toUpperCase() === "ALL") return [];
  return s
    .split("||")
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p.toUpperCase() !== "ALL");
}

export function joinMultiFilterValues(values: string[]): string {
  const clean = Array.from(
    new Set(
      values.map((v) => v.trim()).filter((v) => v.length > 0 && v.toUpperCase() !== "ALL")
    )
  );
  return clean.length === 0 ? "ALL" : clean.join("||");
}

export function toFacetOptionRows(
  counts: FacetCountItem[] | undefined,
  fallbackValues: string[],
  labelMap?: Record<string, string>
): FacetOptionRow[] {
  if (counts && counts.length > 0) {
    const map = new Map<string, number>();
    for (const item of counts) {
      map.set(item.value, item.count);
    }
    for (const fb of fallbackValues) {
      if (!map.has(fb)) {
        map.set(fb, 0);
      }
    }
    return Array.from(map.entries()).map(([value, count]) => ({
      value,
      label: labelMap?.[value] ?? value,
      count,
    }));
  }
  return fallbackValues.map((value) => ({
    value,
    label: labelMap?.[value] ?? value,
    count: 0,
  }));
}

function formatCompactCount(n: number): string {
  if (n >= 10000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return n.toLocaleString("id-ID");
}

export function LookerFacetFilter({
  fieldTitle,
  allLabel,
  value,
  options,
  variant = "darkBar",
  onChange,
}: LookerFacetFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 300,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedValues = useMemo(() => splitMultiFilterValue(value), [value]);
  const selectedSet = useMemo(
    () => new Set(selectedValues.map((v) => v.toLowerCase())),
    [selectedValues]
  );
  const isAllMode = selectedValues.length === 0;

  // Pastikan opsi terpilih tetap terlihat walau sedang 0 hasil pada filter lain
  const mergedOptions = useMemo(() => {
    const existing = new Set(options.map((o) => o.value.toLowerCase()));
    const extras: FacetOptionRow[] = [];
    for (const sv of selectedValues) {
      if (!existing.has(sv.toLowerCase())) {
        extras.push({ value: sv, label: sv, count: 0 });
      }
    }
    return extras.length > 0 ? [...extras, ...options] : options;
  }, [options, selectedValues]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mergedOptions;
    return mergedOptions.filter(
      (o) =>
        o.value.toLowerCase().includes(q) ||
        (o.label ?? "").toLowerCase().includes(q)
    );
  }, [mergedOptions, query]);

  const totalAllCount = useMemo(
    () => mergedOptions.reduce((sum, item) => sum + item.count, 0),
    [mergedOptions]
  );

  const selectedTotalCount = useMemo(() => {
    if (isAllMode) return totalAllCount;
    let sum = 0;
    for (const opt of mergedOptions) {
      if (selectedSet.has(opt.value.toLowerCase())) {
        sum += opt.count;
      }
    }
    return sum;
  }, [isAllMode, mergedOptions, selectedSet, totalAllCount]);

  function updatePopoverPosition() {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = Math.min(320, window.innerWidth - 16);
    let left = rect.left;
    if (left + popWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - popWidth - 8);
    }
    const maxHeightEstimate = 380;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const top =
      spaceBelow >= 220 || spaceBelow >= rect.top
        ? rect.bottom + 6
        : Math.max(8, rect.top - Math.min(maxHeightEstimate, rect.top - 12));

    setCoords({ top, left, width: popWidth });
  }

  function toggleOpen() {
    if (!open) {
      updatePopoverPosition();
      setQuery("");
      setOpen(true);
    } else {
      setOpen(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    function handleReposition() {
      updatePopoverPosition();
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open]);

  function handleToggleItem(itemValue: string) {
    if (isAllMode) {
      // Dari mode ALL -> uncheck 1 item = pilih semua KECUALI item tsb,
      // atau jika opsi > 60 langsung pilih semua hasil pencarian kecuali item tsb.
      const remaining = mergedOptions
        .map((o) => o.value)
        .filter((v) => v.toLowerCase() !== itemValue.toLowerCase());
      onChange(remaining.length === 0 ? "ALL" : joinMultiFilterValues(remaining));
      return;
    }

    const exists = selectedSet.has(itemValue.toLowerCase());
    if (exists) {
      const next = selectedValues.filter(
        (v) => v.toLowerCase() !== itemValue.toLowerCase()
      );
      onChange(next.length === 0 ? "ALL" : joinMultiFilterValues(next));
    } else {
      const next = [...selectedValues, itemValue];
      if (next.length >= mergedOptions.length && mergedOptions.length > 0) {
        onChange("ALL");
      } else {
        onChange(joinMultiFilterValues(next));
      }
    }
  }

  function handleSelectOnly(itemValue: string) {
    onChange(itemValue);
  }

  function handleToggleAllVisible() {
    if (query.trim().length > 0 && filteredOptions.length > 0) {
      // Pilih semua hasil pencarian yang sedang diketik
      onChange(joinMultiFilterValues(filteredOptions.map((o) => o.value)));
      return;
    }
    onChange("ALL");
  }

  const triggerText = useMemo(() => {
    if (isAllMode) return allLabel;
    if (selectedValues.length === 1) {
      const found = mergedOptions.find(
        (o) => o.value.toLowerCase() === selectedValues[0].toLowerCase()
      );
      return found?.label ?? selectedValues[0];
    }
    return `${fieldTitle}: ${selectedValues.length} dipilih`;
  }, [allLabel, fieldTitle, isAllMode, mergedOptions, selectedValues]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`inline-flex h-8 items-center justify-between gap-1.5 rounded-full border px-3 text-xs font-bold shadow-2xs transition focus:outline-none ${
          variant === "redBar" ? "w-full" : "max-w-[230px]"
        } ${
          !isAllMode
            ? "border-[#FFD100] bg-[#FFF8DB] text-zinc-950 ring-1 ring-[#FFD100]"
            : variant === "redBar"
              ? "border-red-950/30 bg-white text-zinc-900 hover:border-zinc-900"
              : "border-zinc-300 bg-white text-zinc-900 hover:border-[#FFD100]"
        }`}
      >
        <span className="truncate">{triggerText}</span>
        <span className="flex shrink-0 items-center gap-1">
          {!isAllMode && (
            <span
              className="rounded-full bg-zinc-900 px-1.5 py-0.25 font-mono text-[10px] font-black text-[#FFD100]"
              title={`Total data terpilih: ${selectedTotalCount.toLocaleString("id-ID")}`}
            >
              {formatCompactCount(selectedTotalCount)}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${
              open ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Filter ${fieldTitle}`}
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-[90] overflow-hidden rounded-xl border-2 border-zinc-900 bg-white shadow-[4px_6px_0px_#18181B]"
          >
            {/* Header Kuning ala Looker Studio */}
            <div className="flex items-center justify-between gap-2 border-b border-amber-300 bg-[#FFE599] px-3 py-2 text-xs font-black text-zinc-900">
              <button
                type="button"
                onClick={handleToggleAllVisible}
                title={
                  query.trim().length > 0
                    ? "Pilih semua yang cocok dengan pencarian"
                    : "Tampilkan semua opsi"
                }
                className="flex min-w-0 items-center gap-2 text-left hover:opacity-80"
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    isAllMode
                      ? "border-zinc-800 bg-zinc-900 text-[#FFD100]"
                      : "border-amber-700 bg-white text-zinc-900"
                  }`}
                >
                  {isAllMode ? (
                    <Check className="h-3 w-3 stroke-[3]" />
                  ) : (
                    <span className="h-0.5 w-2 bg-zinc-900" />
                  )}
                </span>
                <span className="truncate uppercase tracking-wide">{fieldTitle}</span>
              </button>

              <span className="shrink-0 text-[11px] font-extrabold text-zinc-700">
                Total Data
              </span>
            </div>

            {/* Search Input */}
            <div className="flex items-center gap-2 border-b border-zinc-200 bg-white px-3 py-1.5">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ketik untuk mencari..."
                className="w-full bg-transparent text-xs font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Hapus pencarian filter"
                  className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Daftar Opsi + Checkbox + Tombol Hanya + Total Data */}
            <div className="max-h-60 overflow-y-auto py-1">
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs font-semibold text-zinc-500">
                  Opsi tidak ditemukan
                </p>
              ) : (
                filteredOptions.map((opt) => {
                  const checked =
                    isAllMode || selectedSet.has(opt.value.toLowerCase());
                  const displayLabel = opt.label ?? opt.value;
                  return (
                    <div
                      key={opt.value}
                      className={`group flex items-center justify-between gap-2 px-3 py-1.5 text-xs transition hover:bg-amber-50/70 ${
                        checked && !isAllMode ? "bg-amber-50/40 font-extrabold" : "font-semibold"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleItem(opt.value)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                            checked
                              ? "border-amber-600 bg-[#FFE599] text-zinc-950"
                              : "border-zinc-300 bg-white text-transparent"
                          }`}
                        >
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                        <span
                          className="truncate text-zinc-900"
                          title={displayLabel}
                        >
                          {displayLabel}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectOnly(opt.value)}
                          title={`Pilih hanya "${displayLabel}"`}
                          className="rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-[10px] font-black text-[#00529B] opacity-100 transition hover:border-[#00529B] hover:bg-blue-50 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                        >
                          Hanya
                        </button>
                        <span
                          className="min-w-[36px] text-right font-mono text-[11px] font-bold text-zinc-600"
                          title={`${opt.count.toLocaleString("id-ID")} data`}
                        >
                          {formatCompactCount(opt.count)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Total Pilihan & Aksi Cepat */}
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px]">
              <span className="font-bold text-zinc-700">
                {isAllMode ? (
                  <>
                    Semua dipilih:{" "}
                    <strong className="font-mono text-zinc-900">
                      {totalAllCount.toLocaleString("id-ID")}
                    </strong>
                  </>
                ) : (
                  <>
                    {selectedValues.length} dipilih · Total:{" "}
                    <strong className="font-mono text-[#00529B]">
                      {selectedTotalCount.toLocaleString("id-ID")}
                    </strong>
                  </>
                )}
              </span>

              <div className="flex items-center gap-1.5">
                {!isAllMode && (
                  <button
                    type="button"
                    onClick={() => onChange("ALL")}
                    className="rounded border border-zinc-300 bg-white px-2 py-0.5 font-extrabold text-zinc-800 hover:border-zinc-900"
                  >
                    Semua
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded bg-zinc-900 px-2 py-0.5 font-extrabold text-[#FFD100] hover:bg-zinc-800"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
