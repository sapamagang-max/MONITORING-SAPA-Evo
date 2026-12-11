"use client";

import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";
import { SLA_OPTIONS, STANDARD_HOURS } from "@/lib/dashboard/constants";

export type TicketSourceFilter =
  | "ALL"
  | "TEMPAD"
  | "TOKO"
  | "AC_AM"
  | "REQ_BATAL"
  | "HO"
  | "BELUM_LAPOR";

export interface DashboardFilters {
  tanggal: string;
  tipe: "ALL" | "DS" | "REG";
  jam: string;
  sla: string;
  status: string;
  pic: string;
  source: TicketSourceFilter;
  q: string;
}

interface FilterBarProps {
  filters: DashboardFilters;
  statusOptions: string[];
  picOptions: string[];
  extraHours: string[];
  onChange: (next: Partial<DashboardFilters>) => void;
  onReset: () => void;
}

export function FilterBar({
  filters,
  statusOptions,
  picOptions,
  extraHours,
  onChange,
  onReset,
}: FilterBarProps) {
  const mergedHours = Array.from(
    new Set([...STANDARD_HOURS, ...extraHours])
  ).sort();

  const hasActiveFilter =
    filters.tipe !== "ALL" ||
    filters.jam !== "ALL" ||
    filters.sla !== "ALL" ||
    filters.status !== "ALL" ||
    filters.pic !== "ALL" ||
    filters.source !== "ALL" ||
    filters.q.trim() !== "";

  return (
    <div className="sticky top-[68px] z-20 rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
      <div className="grid gap-3 md:grid-cols-12">
        <div className="md:col-span-2">
          <label
            htmlFor="filter-tanggal"
            className="mb-1 block text-[11px] font-extrabold uppercase tracking-wide text-zinc-600"
          >
            Tanggal
          </label>
          <input
            id="filter-tanggal"
            type="date"
            value={filters.tanggal}
            onChange={(e) => onChange({ tanggal: e.target.value })}
            className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <span className="mb-1 flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wide text-zinc-600">
            <InfoTip
              label="Tipe"
              explanation="DS = Toko berawalan DS, REG = Toko Reguler."
            />
          </span>
          <div className="grid h-9 grid-cols-3 rounded-lg border-2 border-zinc-900 bg-zinc-100 p-0.5">
            {(["ALL", "DS", "REG"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChange({ tipe: t })}
                className={`rounded-md text-xs font-black transition-all cursor-pointer ${
                  filters.tipe === t
                    ? "bg-[#00529B] text-white"
                    : "text-zinc-700 hover:text-zinc-900"
                }`}
              >
                {t === "ALL" ? "Semua" : t}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-1">
          <label
            htmlFor="filter-jam"
            className="mb-1 block text-[11px] font-extrabold uppercase tracking-wide text-zinc-600"
          >
            Jam
          </label>
          <select
            id="filter-jam"
            value={filters.jam}
            onChange={(e) => onChange({ jam: e.target.value })}
            className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold text-zinc-900 focus:outline-none"
          >
            <option value="ALL">Semua</option>
            {mergedHours.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="filter-sla"
            className="mb-1 block text-[11px] font-extrabold uppercase tracking-wide text-zinc-600"
          >
            SLA
          </label>
          <select
            id="filter-sla"
            value={filters.sla}
            onChange={(e) => onChange({ sla: e.target.value })}
            className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold text-zinc-900 focus:outline-none"
          >
            <option value="ALL">Semua SLA</option>
            {SLA_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="filter-status"
            className="mb-1 block text-[11px] font-extrabold uppercase tracking-wide text-zinc-600"
          >
            Status PIC
          </label>
          <select
            id="filter-status"
            value={filters.status}
            onChange={(e) => onChange({ status: e.target.value })}
            className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold text-zinc-900 focus:outline-none"
          >
            <option value="ALL">Semua Status</option>
            {statusOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label
            htmlFor="filter-search"
            className="mb-1 block text-[11px] font-extrabold uppercase tracking-wide text-zinc-600"
          >
            Cari Shipment / Toko
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                id="filter-search"
                type="text"
                value={filters.q}
                onChange={(e) => onChange({ q: e.target.value })}
                placeholder="S-2611... atau 1A03"
                className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white pl-8 pr-2.5 text-xs font-semibold text-zinc-900 placeholder:text-zinc-400 focus:bg-[#FFF8D6] focus:outline-none"
              />
            </div>

            {hasActiveFilter ? (
              <Button
                variant="yellow"
                size="sm"
                onClick={onReset}
                title="Reset Filter"
                className="h-9 shrink-0 px-2.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Reset</span>
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="filter-pic" className="font-extrabold text-zinc-700">
              Filter PIC:
            </label>
            <select
              id="filter-pic"
              value={filters.pic}
              onChange={(e) => onChange({ pic: e.target.value })}
              className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold text-zinc-900 focus:outline-none"
            >
              <option value="ALL">Semua PIC</option>
              {picOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="filter-source"
              className="font-extrabold text-zinc-700"
            >
              Laporan TemPad:
            </label>
            <select
              id="filter-source"
              value={filters.source}
              onChange={(e) =>
                onChange({ source: e.target.value as TicketSourceFilter })
              }
              className={`h-8 rounded-lg border-2 border-zinc-900 px-2.5 text-xs font-bold focus:outline-none ${
                filters.source !== "ALL"
                  ? "bg-[#FFD100] text-zinc-900"
                  : "bg-white text-zinc-900"
              }`}
            >
              <option value="ALL">Semua Sumber</option>
              <option value="TEMPAD">Sudah Diisi Toko / AC / AM</option>
              <option value="TOKO">Diisi Anak Toko Saja</option>
              <option value="AC_AM">Diisi AC / AM Saja</option>
              <option value="REQ_BATAL">Pengajuan REQ BATAL</option>
              <option value="TIDAK_BISA_POD">Barang Diterima Tidak Bisa POD</option>
              <option value="HO">Sudah Diproses PIC HO</option>
              <option value="BELUM_LAPOR">Belum Ada Laporan</option>
            </select>
          </div>
        </div>

        <span className="text-[11px] font-semibold text-zinc-500">
          Klik baris tabel untuk mengisi kendala &amp; menyalin nomor AC/AM.
        </span>
      </div>
    </div>
  );
}
