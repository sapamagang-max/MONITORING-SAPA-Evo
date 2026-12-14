"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Database,
  FileSpreadsheet,
  Filter,
  Globe2,
  HardDrive,
  Loader2,
  Maximize2,
  Minimize2,
  PieChart,
  Printer,
  RefreshCw,
  RotateCcw,
  UploadCloud,
} from "lucide-react";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { TabDataExplorer } from "@/components/analytics/tab-data-explorer";
import { TabDriveArchive } from "@/components/analytics/tab-drive-archive";
import { TabGroupingSla } from "@/components/analytics/tab-grouping-sla";
import { TabPicUploads } from "@/components/analytics/tab-pic-uploads";
import { TabRegionalChannel } from "@/components/analytics/tab-regional-channel";
import { exportExecutiveWorkbook } from "@/lib/analytics-excel";
import type {
  AnalyticsDrilldownRow,
  AnalyticsGlobalFilters,
  AnalyticsOverviewResponse,
  DrilldownPresetFilter,
  PicUploadAnalyticsResponse,
} from "@/types/analytics";

type AnalyticsTabKey =
  | "GROUPING"
  | "PIC_UPLOADS"
  | "REGIONAL"
  | "EXPLORER"
  | "DRIVE_ARCHIVE";

type DatePresetKey =
  | "TODAY"
  | "7D"
  | "14D"
  | "30D"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "90D"
  | "ALL"
  | "CUSTOM";

function todayWibIso(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 3600 * 1000);
  return wib.toISOString().slice(0, 10);
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function computePresetDates(
  preset: Exclude<DatePresetKey, "CUSTOM">,
  minAvailableDate?: string | null
): { dateFrom: string; dateTo: string } {
  const today = todayWibIso();
  const [y, m] = today.split("-").map(Number);

  switch (preset) {
    case "TODAY":
      return { dateFrom: today, dateTo: today };
    case "7D":
      return { dateFrom: shiftIsoDate(today, -6), dateTo: today };
    case "14D":
      return { dateFrom: shiftIsoDate(today, -13), dateTo: today };
    case "30D":
      return { dateFrom: shiftIsoDate(today, -29), dateTo: today };
    case "90D":
      return { dateFrom: shiftIsoDate(today, -89), dateTo: today };
    case "THIS_MONTH": {
      const start = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
      return { dateFrom: start, dateTo: today };
    }
    case "LAST_MONTH": {
      const firstThisMonth = new Date(Date.UTC(y, m - 1, 1));
      const lastPrevMonth = new Date(firstThisMonth.getTime() - 86400 * 1000);
      const py = lastPrevMonth.getUTCFullYear();
      const pm = lastPrevMonth.getUTCMonth() + 1;
      const start = `${String(py).padStart(4, "0")}-${String(pm).padStart(2, "0")}-01`;
      const end = lastPrevMonth.toISOString().slice(0, 10);
      return { dateFrom: start, dateTo: end };
    }
    case "ALL":
      return {
        dateFrom: minAvailableDate || shiftIsoDate(today, -364),
        dateTo: today,
      };
  }
}

export function AnalyticsPortal() {
  const { user, profile } = useHoAuth();

  const [activeTab, setActiveTab] = useState<AnalyticsTabKey>("GROUPING");
  const [datePreset, setDatePreset] = useState<DatePresetKey>("7D");
  const [filters, setFilters] = useState<AnalyticsGlobalFilters>(() => {
    const init = computePresetDates("7D");
    return {
      dateFrom: init.dateFrom,
      dateTo: init.dateTo,
      compare: true,
      region: "ALL",
      cabang: "ALL",
      tipe: "ALL",
      sla: "ALL",
      pic: "ALL",
      excludeSampaiTujuan: false,
    };
  });

  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);

  const [overview, setOverview] = useState<AnalyticsOverviewResponse | null>(
    null
  );
  const [picUploads, setPicUploads] =
    useState<PicUploadAnalyticsResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingUploads, setLoadingUploads] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [drilldownPreset, setDrilldownPreset] =
    useState<DrilldownPresetFilter | null>(null);

  const loadOverview = useCallback(
    async (forceRefresh = false) => {
      setLoadingOverview(true);
      setErrorMsg(null);
      try {
        const qs = new URLSearchParams({
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          compare: filters.compare ? "1" : "0",
          region: filters.region,
          cabang: filters.cabang,
          tipe: filters.tipe,
          sla: filters.sla,
          pic: filters.pic,
          excludeSampaiTujuan: filters.excludeSampaiTujuan ? "1" : "0",
          ...(forceRefresh ? { refresh: "1" } : {}),
        });
        const res = await fetch(`/api/analytics/overview?${qs.toString()}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as AnalyticsOverviewResponse & {
          error?: {
            title?: string;
            reason?: string;
            action?: string;
            message?: string;
          };
        };
        if (!res.ok || !json.ok) {
          const msg = [json.error?.title, json.error?.reason, json.error?.action]
            .filter(Boolean)
            .join(" — ");
          setErrorMsg(
            msg || json.error?.message || "Gagal memuat data Analytics & Laporan."
          );
          return;
        }
        setOverview(json);
      } catch {
        setErrorMsg("Tidak dapat terhubung ke server Analytics.");
      } finally {
        setLoadingOverview(false);
      }
    },
    [filters]
  );

  const loadPicUploads = useCallback(async () => {
    setLoadingUploads(true);
    try {
      const qs = new URLSearchParams({
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
      });
      const res = await fetch(`/api/analytics/pic-uploads?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as PicUploadAnalyticsResponse;
      if (res.ok && json.ok) {
        setPicUploads(json);
      }
    } finally {
      setLoadingUploads(false);
    }
  }, [filters.dateFrom, filters.dateTo]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadOverview(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadOverview]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadPicUploads();
    });
    return () => {
      cancelled = true;
    };
  }, [loadPicUploads]);

  useEffect(() => {
    function onFullscreenChange() {
      if (!document.fullscreenElement) {
        setPresentationMode(false);
      }
    }
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  function applyPreset(preset: Exclude<DatePresetKey, "CUSTOM">) {
    const next = computePresetDates(
      preset,
      overview?.meta.availableMinDate ?? null
    );
    setDatePreset(preset);
    setFilters((prev) => ({
      ...prev,
      dateFrom: next.dateFrom,
      dateTo: next.dateTo,
    }));
  }

  function resetAllFilters() {
    const init = computePresetDates("7D");
    setDatePreset("7D");
    setFilters({
      dateFrom: init.dateFrom,
      dateTo: init.dateTo,
      compare: true,
      region: "ALL",
      cabang: "ALL",
      tipe: "ALL",
      sla: "ALL",
      pic: "ALL",
      excludeSampaiTujuan: false,
    });
  }

  async function togglePresentationMode() {
    if (!presentationMode) {
      setPresentationMode(true);
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Abaikan jika browser membatasi fullscreen
      }
    } else {
      setPresentationMode(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Abaikan
      }
    }
  }

  function handleDrilldown(preset: DrilldownPresetFilter) {
    if (preset.cabang || preset.region || preset.sla || preset.tipe) {
      setFilters((prev) => ({
        ...prev,
        cabang: preset.cabang ?? prev.cabang,
        region: preset.region ?? prev.region,
        sla: preset.sla ?? prev.sla,
        tipe: preset.tipe ?? prev.tipe,
      }));
    }
    setDrilldownPreset({
      grouping: preset.grouping,
      source: preset.source,
      statusMode: preset.statusMode,
      search: preset.search,
    });
    setActiveTab("EXPLORER");
  }

  function handleExportSummaryWorkbook(detailRows?: AnalyticsDrilldownRow[]) {
    exportExecutiveWorkbook({
      overview,
      picUploads,
      filters,
      detailRows,
    });
  }

  const activeDimFilterCount = [
    filters.region !== "ALL",
    filters.cabang !== "ALL",
    filters.tipe !== "ALL",
    filters.sla !== "ALL",
    filters.pic !== "ALL",
    filters.excludeSampaiTujuan,
  ].filter(Boolean).length;

  const facets = overview?.meta.facets ?? null;

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900">
      {/* Top Corporate BI Header (Completely distinct from operational Neo-Brutalist UI) */}
      <header className="border-b border-slate-800 bg-gradient-to-r from-[#09192F] via-[#0D2546] to-[#003F7D] text-white print:bg-white print:text-slate-900">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3.5">
            {!presentationMode && (
              <Link
                href="/"
                prefetch={false}
                title="Kembali ke Portal Operasional HO SAPA"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-100 backdrop-blur-xs transition hover:bg-white/20 print:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Operasional</span>
              </Link>
            )}

            <div className="flex items-center gap-2.5 rounded-xl bg-white px-2.5 py-1 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/alfamart-logo.png"
                alt="Alfamart"
                className="h-5 w-auto object-contain"
              />
              <span className="text-xs font-bold text-slate-300">&times;</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/alfagift-logo.png"
                alt="AlfaGift"
                className="h-5 w-auto object-contain"
              />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
                  Analytics &amp; Laporan
                </h1>
                <span className="hidden rounded-full border border-sky-400/30 bg-sky-400/15 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wide text-sky-200 sm:inline-block">
                  Executive BI
                </span>
              </div>
              <p className="hidden text-[11.5px] text-slate-300 md:block">
                Pusat Analisis Deviasi SLA, Evaluasi Follow-Up Lapangan, &amp;
                Kinerja Upload Monitoring SAPA
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {overview?.meta.driveArchivedDaysUsed &&
            overview.meta.driveArchivedDaysUsed > 0 ? (
              <span
                title="Data historis di luar Supabase otomatis digabung dari arsip Google Drive"
                className="hidden items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-400/15 px-2.5 py-1 text-[11px] font-semibold text-sky-100 lg:inline-flex"
              >
                <HardDrive className="h-3 w-3 text-sky-300" />
                RAM + Drive ({overview.meta.driveArchivedDaysUsed}h)
              </span>
            ) : overview?.meta.servedFromRam ? (
              <span
                title="Dihitung 100% dari RAM Server tanpa membebani kuota Egress database"
                className="hidden items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 lg:inline-flex"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                RAM Instant
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => {
                void loadOverview(true);
                void loadPicUploads();
              }}
              disabled={loadingOverview || loadingUploads}
              title="Muat ulang data terbaru"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  loadingOverview || loadingUploads ? "animate-spin" : ""
                }`}
              />
              <span className="hidden sm:inline">Segarkan</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportSummaryWorkbook()}
              disabled={!overview && !picUploads}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-600 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Unduh Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              title="Cetak laporan atau simpan sebagai PDF"
              className="hidden h-8 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 sm:inline-flex"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void togglePresentationMode()}
              title="Tampilan layar penuh untuk rapat pimpinan"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              {presentationMode ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Keluar Presentasi</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Presentasi</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Sticky Global Filter & Navigation Bar */}
      <div className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-md print:static">
        <div className="mx-auto max-w-[1600px] space-y-3 px-4 py-3 sm:px-6 lg:px-8">
          {/* Date Range Presets + Custom Date Inputs + Filter Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-bold text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-[#00529B]" />
                <span>Periode:</span>
              </span>

              {(
                [
                  { id: "TODAY", label: "Hari Ini" },
                  { id: "7D", label: "7 Hari" },
                  { id: "14D", label: "14 Hari" },
                  { id: "30D", label: "30 Hari" },
                  { id: "THIS_MONTH", label: "Bulan Ini" },
                  { id: "LAST_MONTH", label: "Bulan Lalu" },
                  { id: "90D", label: "90 Hari" },
                  { id: "ALL", label: "Semua Data" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`h-7 rounded-lg px-2.5 text-xs font-semibold transition ${
                    datePreset === p.id
                      ? "bg-[#00529B] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                  }`}
                >
                  {p.label}
                </button>
              ))}

              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5">
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setDatePreset("CUSTOM");
                    setFilters((prev) => ({
                      ...prev,
                      dateFrom: e.target.value,
                    }));
                  }}
                  aria-label="Dari tanggal"
                  className="bg-transparent font-mono text-xs font-semibold text-slate-800 focus:outline-none"
                />
                <span className="text-xs text-slate-400">s/d</span>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setDatePreset("CUSTOM");
                    setFilters((prev) => ({
                      ...prev,
                      dateTo: e.target.value,
                    }));
                  }}
                  aria-label="Sampai tanggal"
                  className="bg-transparent font-mono text-xs font-semibold text-slate-800 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={filters.compare}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      compare: e.target.checked,
                    }))
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#00529B]"
                />
                <span>Bandingkan Periode Lalu</span>
              </label>

              <button
                type="button"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
                  showAdvancedFilters || activeDimFilterCount > 0
                    ? "border-blue-300 bg-blue-50 text-[#00529B]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Filter className="h-3.5 w-3.5" />
                <span>
                  Filter Wilayah &amp; SLA
                  {activeDimFilterCount > 0 ? ` (${activeDimFilterCount})` : ""}
                </span>
              </button>

              {activeDimFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Collapsible Dimension Filters */}
          {showAdvancedFilters && (
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
              <div>
                <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Region
                </label>
                <select
                  value={filters.region}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, region: e.target.value }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:outline-none"
                >
                  <option value="ALL">Semua Region</option>
                  {(facets?.regions ?? []).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Cabang
                </label>
                <select
                  value={filters.cabang}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, cabang: e.target.value }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:outline-none"
                >
                  <option value="ALL">Semua Cabang</option>
                  {(facets?.branches ?? []).map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Kanal Tipe Toko
                </label>
                <select
                  value={filters.tipe}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, tipe: e.target.value }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:outline-none"
                >
                  <option value="ALL">Semua (DS &amp; REG)</option>
                  <option value="DS">DS (Drop Store)</option>
                  <option value="REG">REG (Reguler)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Tingkat SLA
                </label>
                <select
                  value={filters.sla}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, sla: e.target.value }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:outline-none"
                >
                  <option value="ALL">Semua Tingkat SLA</option>
                  {(facets?.slas ?? []).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  PIC Penanggung Jawab
                </label>
                <select
                  value={filters.pic}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, pic: e.target.value }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:outline-none"
                >
                  <option value="ALL">Semua PIC</option>
                  {(facets?.pics ?? []).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <label className="inline-flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={filters.excludeSampaiTujuan}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        excludeSampaiTujuan: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#00529B]"
                  />
                  <span className="truncate">Sembunyikan Sampai Tujuan</span>
                </label>
              </div>
            </div>
          )}

          {/* Module Navigation Tabs */}
          <nav className="-mb-3 flex items-center gap-1 overflow-x-auto pt-0.5 print:hidden">
            {(
              [
                {
                  id: "GROUPING",
                  label: "1. Alasan Follow-Up & Deviasi SLA",
                  icon: PieChart,
                },
                {
                  id: "PIC_UPLOADS",
                  label: "2. Rekap Upload Data PIC",
                  icon: UploadCloud,
                },
                {
                  id: "REGIONAL",
                  label: "3. Wilayah, DS vs REG & Komparasi",
                  icon: Globe2,
                },
                {
                  id: "EXPLORER",
                  label: "4. Penarikan Data & Rincian",
                  icon: Database,
                },
                {
                  id: "DRIVE_ARCHIVE",
                  label: "5. Arsip Google Drive",
                  icon: HardDrive,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition sm:text-[13px] ${
                    isActive
                      ? "border-[#00529B] text-[#00529B]"
                      : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        {errorMsg ? (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        {overview?.meta.archiveNotice && activeTab !== "DRIVE_ARCHIVE" ? (
          <div className="mb-4 rounded-2xl border border-sky-200 bg-sky-50/90 px-5 py-3 text-xs font-medium text-sky-900">
            {overview.meta.archiveNotice}
          </div>
        ) : null}

        {activeTab === "GROUPING" && (
          <>
            {loadingOverview && !overview ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-24 text-slate-500">
                <Loader2 className="h-8 w-8 animate-spin text-[#00529B]" />
                <p className="mt-3 text-sm font-medium">
                  Mengagregasi data alasan follow-up &amp; SLA...
                </p>
              </div>
            ) : overview ? (
              <TabGroupingSla data={overview} onDrilldown={handleDrilldown} />
            ) : null}
          </>
        )}

        {activeTab === "PIC_UPLOADS" && (
          <TabPicUploads data={picUploads} loading={loadingUploads} />
        )}

        {activeTab === "REGIONAL" && (
          <>
            {loadingOverview && !overview ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-24 text-slate-500">
                <Loader2 className="h-8 w-8 animate-spin text-[#00529B]" />
                <p className="mt-3 text-sm font-medium">
                  Menyiapkan perbandingan wilayah &amp; kanal...
                </p>
              </div>
            ) : overview ? (
              <TabRegionalChannel
                data={overview}
                onDrilldown={handleDrilldown}
              />
            ) : null}
          </>
        )}

        {activeTab === "EXPLORER" && (
          <TabDataExplorer
            globalFilters={filters}
            facets={facets}
            preset={drilldownPreset}
            onExportFullWorkbookWithDetails={(rows) =>
              handleExportSummaryWorkbook(rows)
            }
          />
        )}

        {activeTab === "DRIVE_ARCHIVE" && (
          <TabDriveArchive isSuperAdmin={user?.role === "super_admin"} />
        )}

        {/* Executive Footer */}
        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 text-[11.5px] text-slate-400">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="h-3.5 w-3.5 text-[#00529B]" />
            <span>
              Sistem SAPA Executive Intelligence • Alfamart &times; AlfaGift
            </span>
          </div>
          <div>
            Diakses oleh:{" "}
            <strong className="font-semibold text-slate-600">
              {profile?.nama_panggilan || user?.nama || "PIC"}
            </strong>
          </div>
        </footer>
      </main>
    </div>
  );
}
