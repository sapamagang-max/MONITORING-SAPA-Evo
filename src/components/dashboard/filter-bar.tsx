"use client";

import {
  Calendar,
  Columns3,
  Download,
  EyeOff,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  WrapText,
} from "lucide-react";
import { SLA_OPTIONS, STANDARD_HOURS } from "@/lib/dashboard/constants";
import { getTodayDateWIB, shiftDateWIB } from "@/lib/utils";
import type { MonitoringFacets } from "@/types/database";

export type TicketSourceFilter =
  | "ALL"
  | "TEMPAD"
  | "TOKO"
  | "AC_AM"
  | "REQ_BATAL"
  | "TIDAK_BISA_POD"
  | "HO"
  | "BELUM_LAPOR";

export type DateScopeMode = "SINGLE" | "RANGE";

export interface DashboardFilters {
  tanggal: string;
  includeYesterday: boolean;
  dateMode: DateScopeMode;
  dateFrom: string;
  dateTo: string;
  tipe: "ALL" | "DS" | "REG";
  jam: string;
  sla: string;
  status: string;
  pic: string;
  region: string;
  cabang: string;
  namaAm: string;
  namaAc: string;
  shipDate: string;
  orderType: string;
  statusPusat: string;
  source: TicketSourceFilter;
  q: string;
}

interface FilterBarProps {
  filters: DashboardFilters;
  facets: MonitoringFacets;
  availableDates: string[];
  statusOptions: string[];
  picOptions: string[];
  extraHours: string[];
  userName: string;
  lastUpdatedLabel: string;
  sseConnected: boolean;
  hideSampaiTujuan: boolean;
  wrapText: boolean;
  visibleColCount: number;
  refreshing: boolean;
  showSpreadsheetControls?: boolean;
  onChange: (next: Partial<DashboardFilters>) => void;
  onToggleHideSampaiTujuan: () => void;
  onToggleWrapText: () => void;
  onOpenColumnDrawer: () => void;
  onExportCsv: () => void;
  onManualRefresh: () => void;
  onReset: () => void;
}

export function FilterBar({
  filters,
  facets,
  availableDates,
  statusOptions,
  picOptions,
  extraHours,
  userName,
  lastUpdatedLabel,
  sseConnected,
  hideSampaiTujuan,
  wrapText,
  visibleColCount,
  refreshing,
  showSpreadsheetControls = true,
  onChange,
  onToggleHideSampaiTujuan,
  onToggleWrapText,
  onOpenColumnDrawer,
  onExportCsv,
  onManualRefresh,
  onReset,
}: FilterBarProps) {
  const todayWib = getTodayDateWIB();
  const yesterdayWib = shiftDateWIB(todayWib, -1);

  const mergedHours = Array.from(
    new Set([...STANDARD_HOURS, ...facets.jams, ...extraHours])
  ).sort((a, b) => a.replace(".", ":").localeCompare(b.replace(".", ":")));

  const mergedStatuses = Array.from(
    new Set([
      ...statusOptions,
      ...facets.statuses,
      "Sudah Batal",
      "Sudah Dikirim",
    ])
  );

  const mergedPics = Array.from(new Set([...picOptions, ...facets.pics])).sort(
    (a, b) => a.localeCompare(b, "id")
  );

  const activeFilterCount = [
    filters.tipe !== "ALL",
    filters.jam !== "ALL",
    filters.sla !== "ALL",
    filters.status !== "ALL",
    filters.pic !== "ALL",
    filters.region !== "ALL",
    filters.cabang !== "ALL",
    filters.namaAm !== "ALL",
    filters.namaAc !== "ALL",
    filters.shipDate !== "ALL",
    filters.orderType !== "ALL",
    filters.statusPusat !== "ALL",
    filters.source !== "ALL",
    filters.q.trim().length > 0,
  ].filter(Boolean).length;

  const isYesterdayOnly =
    filters.dateMode === "SINGLE" &&
    !filters.includeYesterday &&
    filters.tanggal === yesterdayWib;
  const isTodayOnly =
    filters.dateMode === "SINGLE" &&
    !filters.includeYesterday &&
    filters.tanggal === todayWib;

  const pillSelectClass =
    "h-8 max-w-[175px] rounded-full border border-zinc-300 bg-white px-3 text-xs font-bold text-zinc-900 shadow-2xs transition focus:border-[#FFD100] focus:outline-none";

  const redBarSelectClass =
    "h-8 w-full rounded-full border border-red-950/30 bg-white px-3 text-xs font-bold text-zinc-900 shadow-2xs transition focus:border-[#FFD100] focus:outline-none";

  return (
    <search
      aria-label="Filter Monitoring Spreadsheet SAPA"
      className="overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[3px_3px_0px_#18181B]"
    >
      {/* BARIS 1 — Bar Pill Filter Utama (Gaya Looker / Spreadsheet Slicer) */}
      <div className="flex flex-wrap items-center gap-2 bg-zinc-950 px-3.5 py-2.5">
        <select
          value={filters.region}
          onChange={(e) =>
            onChange({
              region: e.target.value,
              cabang: "ALL",
              namaAm: "ALL",
              namaAc: "ALL",
            })
          }
          aria-label="Filter Regional"
          className={pillSelectClass}
        >
          <option value="ALL">Regional (Semua)</option>
          {facets.regions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          value={filters.tipe}
          onChange={(e) =>
            onChange({ tipe: e.target.value as DashboardFilters["tipe"] })
          }
          aria-label="Filter Tipe Toko"
          className={pillSelectClass}
        >
          <option value="ALL">Tipe Toko (DS &amp; REG)</option>
          <option value="DS">DS (Dark Store)</option>
          <option value="REG">REG (Reguler)</option>
        </select>

        <select
          value={filters.status}
          onChange={(e) => onChange({ status: e.target.value })}
          aria-label="Filter Status Penanganan"
          className={pillSelectClass}
        >
          <option value="ALL">Status (Semua)</option>
          {mergedStatuses.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={filters.sla}
          onChange={(e) => onChange({ sla: e.target.value })}
          aria-label="Filter SLA"
          className={pillSelectClass}
        >
          <option value="ALL">SLA Category (Semua)</option>
          {SLA_OPTIONS.map((sla) => (
            <option key={sla} value={sla}>
              {sla}
            </option>
          ))}
        </select>

        <select
          value={filters.source}
          onChange={(e) =>
            onChange({ source: e.target.value as TicketSourceFilter })
          }
          aria-label="Filter Sumber Update"
          className={pillSelectClass}
        >
          <option value="ALL">Sumber Update (Semua)</option>
          <option value="TEMPAD">Semua Update TemPad</option>
          <option value="TOKO">Update Anak Toko</option>
          <option value="AC_AM">Update AC / AM</option>
          <option value="REQ_BATAL">Pengajuan REQ BATAL</option>
          <option value="TIDAK_BISA_POD">Barang Diterima Tidak Bisa POD</option>
          <option value="HO">Update PIC HO</option>
          <option value="BELUM_LAPOR">Belum Diisi</option>
        </select>

        <select
          value={filters.statusPusat}
          onChange={(e) => onChange({ statusPusat: e.target.value })}
          aria-label="Filter Status Pusat"
          className={pillSelectClass}
        >
          <option value="ALL">Status Pusat (Semua)</option>
          {facets.statusOrderPusat.map((sp) => (
            <option key={sp} value={sp}>
              {sp}
            </option>
          ))}
        </select>

        <select
          value={filters.pic}
          onChange={(e) => onChange({ pic: e.target.value })}
          aria-label="Filter PIC"
          className={pillSelectClass}
        >
          <option value="ALL">PIC HO (Semua)</option>
          <option value={userName}>PIC Saya ({userName})</option>
          <option value="Belum Dipetakan">Belum Dipetakan</option>
          {mergedPics
            .filter((p) => p.toUpperCase() !== userName.toUpperCase())
            .map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
        </select>
      </div>

      {/* BARIS 2 — Bar Filter Operasional Cascading (Merah Alfamart) + Last Update */}
      <div className="bg-[#B91C1C] px-3.5 py-2.5 text-white">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
          <div>
            <span className="mb-1 block text-[10px] font-black uppercase tracking-wide text-red-100">
              Filter Branch
            </span>
            <select
              value={filters.cabang}
              onChange={(e) =>
                onChange({
                  cabang: e.target.value,
                  namaAm: "ALL",
                  namaAc: "ALL",
                })
              }
              aria-label="Filter Branch / Cabang"
              className={redBarSelectClass}
            >
              <option value="ALL">Semua Branch ({facets.branches.length})</option>
              {facets.branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-black uppercase tracking-wide text-red-100">
              Filter AM
            </span>
            <select
              value={filters.namaAm}
              onChange={(e) =>
                onChange({
                  namaAm: e.target.value,
                  namaAc: "ALL",
                })
              }
              aria-label="Filter Nama AM"
              className={redBarSelectClass}
            >
              <option value="ALL">Semua AM ({facets.ams.length})</option>
              {facets.ams.map((am) => (
                <option key={am} value={am}>
                  {am}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-black uppercase tracking-wide text-red-100">
              Filter AC
            </span>
            <select
              value={filters.namaAc}
              onChange={(e) => onChange({ namaAc: e.target.value })}
              aria-label="Filter Nama AC"
              className={redBarSelectClass}
            >
              <option value="ALL">Semua AC ({facets.acs.length})</option>
              {facets.acs.map((ac) => (
                <option key={ac} value={ac}>
                  {ac}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-black uppercase tracking-wide text-red-100">
              Filter Jadwal Kirim
            </span>
            <select
              value={filters.shipDate}
              onChange={(e) => onChange({ shipDate: e.target.value })}
              aria-label="Filter Jadwal Kirim"
              className={redBarSelectClass}
            >
              <option value="ALL">Semua Ship Date</option>
              {facets.shipDates.map((sd) => (
                <option key={sd} value={sd}>
                  {sd}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-black uppercase tracking-wide text-red-100">
              Filter Order Type
            </span>
            <select
              value={filters.orderType}
              onChange={(e) => onChange({ orderType: e.target.value })}
              aria-label="Filter Order Type"
              className={redBarSelectClass}
            >
              <option value="ALL">Semua Order Type</option>
              {facets.orderTypes.map((ot) => (
                <option key={ot} value={ot}>
                  {ot}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-black uppercase tracking-wide text-red-100">
              Filter Jam Tarikan
            </span>
            <select
              value={filters.jam}
              onChange={(e) => onChange({ jam: e.target.value })}
              aria-label="Filter Jam Tarikan"
              className={redBarSelectClass}
            >
              <option value="ALL">Semua Jam</option>
              {mergedHours.map((jam) => (
                <option key={jam} value={jam}>
                  {jam.replace(".", ":")} WIB
                </option>
              ))}
            </select>
          </div>

          {/* Box Last Update Real-Time */}
          <div className="col-span-2 flex flex-col justify-end sm:col-span-1">
            <div className="flex h-[50px] flex-col justify-center rounded-xl border border-red-950/30 bg-white px-2.5 py-1 text-zinc-900 shadow-2xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9px] font-bold uppercase tracking-wide text-zinc-500">
                  Last Update
                </span>
                <span
                  title={
                    sseConnected
                      ? "Tersambung Real-Time SSE ke server Rust Railway"
                      : "Menghubungkan ulang saluran live..."
                  }
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.25 text-[9px] font-black ${
                    sseConnected
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  <Radio
                    className={`h-2.5 w-2.5 ${sseConnected ? "animate-pulse" : ""}`}
                    aria-hidden="true"
                  />
                  {sseConnected ? "LIVE" : "SYNC"}
                </span>
              </div>
              <p className="truncate font-mono text-[11px] font-black text-zinc-900">
                {lastUpdatedLabel || "Memuat..."}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* BARIS 3 — Kontrol Tanggal (Hari Ini / + Kemarin / Kemarin Saja / Lama / Rentang) + Cari + Atur Kolom */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-[#FFFDF5] px-3.5 py-2.5">
        {/* Kiri: Kontrol Tanggal & Pencarian */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Tombol cepat tanggal */}
          <div className="inline-flex items-center overflow-hidden rounded-lg border-2 border-zinc-900 bg-white text-xs font-extrabold">
            <button
              type="button"
              onClick={() =>
                onChange({
                  dateMode: "SINGLE",
                  tanggal: todayWib,
                  includeYesterday: false,
                })
              }
              className={`h-8 px-2.5 transition ${
                isTodayOnly
                  ? "bg-[#00529B] text-white"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  dateMode: "SINGLE",
                  tanggal: yesterdayWib,
                  includeYesterday: false,
                })
              }
              className={`h-8 border-l border-zinc-300 px-2.5 transition ${
                isYesterdayOnly
                  ? "bg-amber-500 text-zinc-950"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              Kemarin Saja
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  dateMode: filters.dateMode === "RANGE" ? "SINGLE" : "RANGE",
                  dateFrom: filters.dateFrom || shiftDateWIB(todayWib, -3),
                  dateTo: filters.dateTo || todayWib,
                  includeYesterday: false,
                })
              }
              className={`h-8 border-l border-zinc-300 px-2.5 transition ${
                filters.dateMode === "RANGE"
                  ? "bg-zinc-900 text-[#FFD100]"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              Rentang / Lama
            </button>
          </div>

          {/* Input Tanggal atau Rentang Tanggal */}
          {filters.dateMode === "RANGE" ? (
            <div className="flex flex-wrap items-center gap-1">
              <label className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold">
                <span className="text-[10px] text-zinc-500">Dari</span>
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => onChange({ dateFrom: e.target.value })}
                  aria-label="Tanggal mulai"
                  className="bg-transparent font-bold text-zinc-900 focus:outline-none"
                />
              </label>
              <label className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold">
                <span className="text-[10px] text-zinc-500">s/d</span>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => onChange({ dateTo: e.target.value })}
                  aria-label="Tanggal akhir"
                  className="bg-transparent font-bold text-zinc-900 focus:outline-none"
                />
              </label>
            </div>
          ) : (
            <>
              <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold text-zinc-900">
                <Calendar className="h-3.5 w-3.5 text-[#00529B]" aria-hidden="true" />
                <input
                  type="date"
                  value={filters.tanggal}
                  onChange={(e) =>
                    onChange({ dateMode: "SINGLE", tanggal: e.target.value })
                  }
                  aria-label="Pilih tanggal data"
                  className="bg-transparent font-bold text-zinc-900 focus:outline-none"
                />
              </label>

              {/* Checkbox Tampilkan Kemarin */}
              <label
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border-2 px-2.5 text-xs font-extrabold transition ${
                  filters.includeYesterday
                    ? "border-amber-600 bg-amber-100 text-amber-950"
                    : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
                }`}
              >
                <input
                  type="checkbox"
                  checked={filters.includeYesterday}
                  onChange={(e) =>
                    onChange({
                      dateMode: "SINGLE",
                      includeYesterday: e.target.checked,
                    })
                  }
                  className="h-3.5 w-3.5 accent-amber-600"
                />
                <span>Tampilkan Kemarin</span>
              </label>
            </>
          )}

          {/* Dropdown cepat loncat ke tanggal historis yang tersedia di DB */}
          {availableDates.length > 1 && (
            <select
              value={filters.dateMode === "SINGLE" ? filters.tanggal : ""}
              onChange={(e) => {
                if (!e.target.value) return;
                onChange({
                  dateMode: "SINGLE",
                  tanggal: e.target.value,
                  includeYesterday: false,
                });
              }}
              aria-label="Pilih tanggal data tersedia"
              className="h-8 rounded-lg border border-zinc-300 bg-white px-2 text-xs font-bold text-zinc-700 hover:border-zinc-900 focus:outline-none"
            >
              <option value="">Arsip Tanggal ({availableDates.length})</option>
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                  {d === todayWib
                    ? " (Hari Ini)"
                    : d === yesterdayWib
                      ? " (Kemarin)"
                      : ""}
                </option>
              ))}
            </select>
          )}

          {/* Kotak Pencarian Cepat */}
          <div className="relative w-52 sm:w-64">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filters.q}
              onChange={(e) => onChange({ q: e.target.value })}
              placeholder="Cari shipment / toko / konsumen..."
              aria-label="Cari shipment, kode toko, konsumen, AC, atau kendala"
              className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white pl-8 pr-2.5 text-xs font-bold text-zinc-900 placeholder:text-zinc-400 focus:border-[#00529B] focus:outline-none"
            />
          </div>
        </div>

        {/* Kanan: Kontrol Spreadsheet & Aksi */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleHideSampaiTujuan}
            aria-pressed={hideSampaiTujuan}
            title="Sembunyikan order yang status pusatnya Sampai Tujuan"
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
              hideSampaiTujuan
                ? "border-zinc-900 bg-zinc-900 text-[#FFD100]"
                : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Hide Sampai</span>
          </button>

          {showSpreadsheetControls && (
            <>
              <button
                type="button"
                onClick={onToggleWrapText}
                aria-pressed={wrapText}
                title="Bungkus teks panjang ke baris baru"
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
                  wrapText
                    ? "border-[#00529B] bg-blue-50 text-[#00529B]"
                    : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
                }`}
              >
                <WrapText className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">Wrap</span>
              </button>

              <button
                type="button"
                onClick={onOpenColumnDrawer}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-emerald-600 px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition hover:bg-emerald-700 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
              >
                <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Atur Kolom ({visibleColCount})</span>
              </button>

              <button
                type="button"
                onClick={onExportCsv}
                title="Export CSV sesuai kolom dan urutan aktif Anda"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-bold text-zinc-800 hover:border-zinc-900"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">CSV</span>
              </button>
            </>
          )}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2.5 text-xs font-extrabold text-red-700 hover:bg-red-100"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset ({activeFilterCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onManualRefresh}
            disabled={refreshing}
            title="Muat ulang data segar dari server"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-bold text-zinc-800 hover:border-zinc-900 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#00529B] ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </search>
  );
}
