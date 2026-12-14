"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Search,
} from "lucide-react";
import { exportDrilldownTableOnly } from "@/lib/analytics-excel";
import type {
  AnalyticsDrilldownResponse,
  AnalyticsDrilldownRow,
  AnalyticsFacets,
  AnalyticsGlobalFilters,
  DrilldownPresetFilter,
} from "@/types/analytics";

interface TabDataExplorerProps {
  globalFilters: AnalyticsGlobalFilters;
  facets: AnalyticsFacets | null;
  preset: DrilldownPresetFilter | null;
  onExportFullWorkbookWithDetails: (rows: AnalyticsDrilldownRow[]) => void;
}

const fmtInt = new Intl.NumberFormat("id-ID");

function sourcePill(src: AnalyticsDrilldownRow["followupSource"]) {
  switch (src) {
    case "TOKO":
      return (
        <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
          Anak Toko
        </span>
      );
    case "AC":
      return (
        <span className="inline-flex rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-800">
          AC / AM
        </span>
      );
    case "PIC":
      return (
        <span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[10.5px] font-bold text-[#00529B]">
          PIC HO
        </span>
      );
    default:
      return (
        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-500">
          Belum Respon
        </span>
      );
  }
}

export function TabDataExplorer({
  globalFilters,
  facets,
  preset,
  onExportFullWorkbookWithDetails,
}: TabDataExplorerProps) {
  const [grouping, setGrouping] = useState<string>(preset?.grouping ?? "ALL");
  const [source, setSource] = useState<string>(preset?.source ?? "ALL");
  const [statusMode, setStatusMode] = useState<string>(
    preset?.statusMode ?? "ALL"
  );
  const [search, setSearch] = useState<string>(preset?.search ?? "");
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(30);

  const [result, setResult] = useState<AnalyticsDrilldownResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  // Sync preset when user drills down from a chart
  useEffect(() => {
    if (!preset) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setGrouping(preset.grouping ?? "ALL");
      setSource(preset.source ?? "ALL");
      setStatusMode(preset.statusMode ?? "ALL");
      setSearch(preset.search ?? "");
      setPage(1);
    });
    return () => {
      cancelled = true;
    };
  }, [preset]);

  const fetchRows = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      try {
        const res = await fetch("/api/analytics/drilldown", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dateFrom: globalFilters.dateFrom,
            dateTo: globalFilters.dateTo,
            region: globalFilters.region,
            cabang: globalFilters.cabang,
            tipe: globalFilters.tipe,
            sla: globalFilters.sla,
            pic: globalFilters.pic,
            excludeSampaiTujuan: globalFilters.excludeSampaiTujuan,
            grouping,
            source,
            statusMode,
            search,
            page: targetPage,
            pageSize,
            exportAll: false,
          }),
        });
        const json = (await res.json()) as AnalyticsDrilldownResponse;
        if (json.ok) {
          setResult(json);
        }
      } finally {
        setLoading(false);
      }
    },
    [
      globalFilters,
      grouping,
      source,
      statusMode,
      search,
      pageSize,
    ]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void fetchRows(page);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchRows, page]);

  async function handleExportFiltered(mode: "TABLE_ONLY" | "FULL_EXECUTIVE") {
    setExporting(true);
    try {
      const res = await fetch("/api/analytics/drilldown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateFrom: globalFilters.dateFrom,
          dateTo: globalFilters.dateTo,
          region: globalFilters.region,
          cabang: globalFilters.cabang,
          tipe: globalFilters.tipe,
          sla: globalFilters.sla,
          pic: globalFilters.pic,
          excludeSampaiTujuan: globalFilters.excludeSampaiTujuan,
          grouping,
          source,
          statusMode,
          search,
          exportAll: true,
        }),
      });
      const json = (await res.json()) as AnalyticsDrilldownResponse;
      if (json.ok) {
        if (mode === "TABLE_ONLY") {
          exportDrilldownTableOnly(
            json.rows,
            globalFilters.dateFrom,
            globalFilters.dateTo
          );
        } else {
          onExportFullWorkbookWithDetails(json.rows);
        }
      }
    } finally {
      setExporting(false);
    }
  }

  function resetSubFilters() {
    setGrouping("ALL");
    setSource("ALL");
    setStatusMode("ALL");
    setSearch("");
    setPage(1);
  }

  const totalRows = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

  return (
    <div className="space-y-5">
      {/* Sub-Filter & Export Control Card */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Pusat Penarikan Data & Eksplorasi Rincian Pesanan
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Saring rincian pesanan berdasarkan alasan Grouping, sumber respon,
              maupun kondisi SLA lalu unduh ke Excel (.xlsx).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting || totalRows === 0}
              onClick={() => handleExportFiltered("TABLE_ONLY")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 text-[#00529B]" />
              )}
              <span>
                Unduh Tabel Ini ({fmtInt.format(totalRows)} Baris .xlsx)
              </span>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={() => handleExportFiltered("FULL_EXECUTIVE")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#00529B] px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#003E78] disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span>Paket Lengkap 5-Sheet + Detail (.xlsx)</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Alasan (Grouping)
            </label>
            <select
              value={grouping}
              onChange={(e) => {
                setGrouping(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Semua Alasan Grouping</option>
              <option value="__UNMAPPED__">
                [Belum Diisi Grouping / Belum Follow-Up]
              </option>
              {(facets?.groupings ?? []).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Sumber Follow-Up
            </label>
            <select
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Semua Sumber</option>
              <option value="TOKO">Anak Toko (TemPad)</option>
              <option value="AC">AC / AM (TemPad)</option>
              <option value="PIC">PIC HO (Sistem SAPA)</option>
              <option value="NONE">Belum Ada Respon</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Segmen Kondisi
            </label>
            <select
              value={statusMode}
              onChange={(e) => {
                setStatusMode(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Semua Pesanan Pantauan</option>
              <option value="OVER_1H">Melewati Target &gt; 1 Jam</option>
              <option value="EARLY_ALERT">Pantauan Dini &lt; 1 Jam</option>
              <option value="STUCK">Stuck Berulang (&ge; 2 Tarikan Jam)</option>
              <option value="REQ_BATAL">Khusus Pengajuan REQ BATAL</option>
              <option value="PENDING">Belum Selesai Diproses</option>
              <option value="DONE">Sudah Selesai Diproses</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Cari Shipment / Toko / AC / Kendala
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Ketik nomor shipment, kode/nama toko, AC..."
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#00529B] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={resetSubFilters}
                title="Reset filter rincian"
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Paginated Results Table */}
      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 text-xs">
          <div className="font-semibold text-slate-600">
            Menampilkan{" "}
            <strong className="text-slate-900 tabular-nums">
              {fmtInt.format(result?.rows.length ?? 0)}
            </strong>{" "}
            dari{" "}
            <strong className="text-slate-900 tabular-nums">
              {fmtInt.format(totalRows)}
            </strong>{" "}
            pesanan cocok
            {result?.servedFromRam ? (
              <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                RAM Cache 0-Egress
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 font-semibold text-slate-700 tabular-nums">
              Hal {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-2.5">Tanggal & Jam</th>
                <th className="px-3 py-2.5">Shipment</th>
                <th className="px-3 py-2.5">Toko & Cabang</th>
                <th className="px-3 py-2.5">SLA</th>
                <th className="px-3 py-2.5">Alasan (Grouping)</th>
                <th className="px-3 py-2.5">Rincian Kendala</th>
                <th className="px-3 py-2.5">Sumber</th>
                <th className="px-4 py-2.5">Status Monitoring</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#00529B]" />
                    <div className="mt-1.5 text-xs">Memuat rincian data...</div>
                  </td>
                </tr>
              ) : (result?.rows.length ?? 0) === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-xs text-slate-400"
                  >
                    Tidak ada pesanan yang cocok dengan kombinasi filter ini.
                  </td>
                </tr>
              ) : (
                result?.rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <div className="font-mono font-semibold text-slate-900">
                        {r.tanggal}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {r.firstJam}
                        {r.jamCount > 1
                          ? ` → ${r.lastJam} (${r.jamCount}x)`
                          : ""}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <div className="font-mono font-bold text-[#00529B]">
                        {r.shipment}
                      </div>
                      <span className="rounded bg-slate-100 px-1.5 py-0.25 text-[10px] font-bold text-slate-600">
                        {r.tipe}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900">
                        {r.kodeToko ? `${r.kodeToko} — ` : ""}
                        {r.namaToko || "-"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.cabang || "-"} {r.namaAc ? `• AC: ${r.namaAc}` : ""}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-800">
                      {r.sla || "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.grouping ? (
                        <span className="inline-flex rounded-md border border-blue-200 bg-blue-50/70 px-2 py-0.5 text-[11px] font-semibold text-[#00529B]">
                          {r.grouping}
                        </span>
                      ) : (
                        <span className="text-[11px] italic text-slate-400">
                          Belum diisi
                        </span>
                      )}
                    </td>
                    <td
                      className="max-w-xs truncate px-3 py-2.5 text-slate-600"
                      title={r.kendala || undefined}
                    >
                      {r.kendala || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {sourcePill(r.followupSource)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          r.isDone
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
