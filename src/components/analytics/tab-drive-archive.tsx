"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Cloud,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FolderArchive,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type {
  AnalyticsArchivesResponse,
  DriveArchiveIndexItem,
} from "@/types/analytics";

interface TabDriveArchiveProps {
  isSuperAdmin: boolean;
}

const fmtInt = new Intl.NumberFormat("id-ID");

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function statusPill(item: DriveArchiveIndexItem) {
  if (item.purgedFromDbAt) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10.5px] font-bold text-indigo-800">
        <Cloud className="h-3 w-3" />
        Arsip Drive (DB Dibersihkan)
      </span>
    );
  }
  if (item.status === "VERIFIED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        Terverifikasi di Drive
      </span>
    );
  }
  if (item.status === "UPLOADED") {
    return (
      <span className="inline-flex rounded-full bg-sky-50 px-2.5 py-0.5 text-[10.5px] font-bold text-sky-700">
        Terunggah
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-700">
      {item.status}
    </span>
  );
}

export function TabDriveArchive({ isSuperAdmin }: TabDriveArchiveProps) {
  const [data, setData] = useState<AnalyticsArchivesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subView, setSubView] = useState<"DAILY" | "REGIONS" | "MASTER">(
    "DAILY"
  );
  const [regionScopeFilter, setRegionScopeFilter] = useState<
    "MONTHLY" | "YEARLY" | "DAILY"
  >("MONTHLY");
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");

  const loadArchives = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analytics/archives", { cache: "no-store" });
      const json = (await res.json()) as AnalyticsArchivesResponse & {
        error?: { title?: string; reason?: string; action?: string; message?: string };
      };
      if (!res.ok || !json.ok) {
        const msg = [json.error?.title, json.error?.reason, json.error?.action]
          .filter(Boolean)
          .join(" — ");
        setError(msg || json.error?.message || "Gagal memuat katalog arsip Drive.");
        return;
      }
      setData(json);
    } catch {
      setError("Tidak dapat terhubung ke server katalog arsip Drive.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadArchives();
    });
    return () => {
      cancelled = true;
    };
  }, [loadArchives]);

  const regionRows = useMemo(() => {
    if (!data) return [];
    const base =
      regionScopeFilter === "MONTHLY"
        ? data.regionMonthlyArchives
        : regionScopeFilter === "YEARLY"
          ? data.regionYearlyArchives
          : data.regionDailyArchives;
    if (selectedRegion === "ALL") return base;
    return base.filter((r) => r.region === selectedRegion);
  }, [data, regionScopeFilter, selectedRegion]);

  const availableRegions = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    for (const item of [
      ...data.regionMonthlyArchives,
      ...data.regionYearlyArchives,
      ...data.regionDailyArchives,
    ]) {
      if (item.region && item.region !== "ALL") set.add(item.region);
    }
    return Array.from(set).sort();
  }, [data]);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-[#00529B]" />
        <p className="mt-2.5 text-xs font-semibold">
          Memuat katalog Pusat Data Monitoring Google Drive...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-800">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const s = data.summary;
  const st = data.settings;

  return (
    <div className="space-y-6">
      {/* Banner Status Pusat Data Google Drive */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00529B] text-white">
            <HardDrive className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                Pusat Data Monitoring — Arsip Google Drive
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  data.driveReady
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-800"
                }`}
              >
                {data.driveReady
                  ? `Terhubung: /${st.rootFolderName}`
                  : "Google Drive Belum Terkonfigurasi"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Arsip otomatis harian (5 Region + Pusat Nasional + Riwayat Update),
              kumpulan Bulanan &amp; Tahunan, serta file mesin terkompresi (
              <code>.jsonl.gz</code>) yang dibaca otomatis oleh Analytics saat
              menampilkan data historis jangka panjang.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadArchives()}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Segarkan Katalog</span>
          </button>

          {isSuperAdmin && (
            <Link
              href="/admin/?tab=cleanup"
              prefetch={false}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#00529B] px-3.5 text-xs font-bold text-white hover:bg-[#003F7D]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Kelola Auto-Purge &amp; Backup Manual</span>
            </Link>
          )}
        </div>
      </div>

      {/* Diagnosa Otomatis Ramah Pengguna Jika Ada Kendala Backup */}
      {data.lastDiagnostic ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 px-5 py-4 text-xs text-amber-950 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <div className="text-sm font-extrabold">
                Diagnosa Sistem Arsip: {data.lastDiagnostic.title}
              </div>
              <p className="leading-relaxed text-amber-900">
                <strong>Penyebab:</strong> {data.lastDiagnostic.reason}
              </p>
              <p className="leading-relaxed text-amber-900">
                <strong>Cara Mengatasi:</strong> {data.lastDiagnostic.solution}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* 4 KPI Arsip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Hari Terarsip &amp; Terverifikasi</span>
            <Calendar className="h-4 w-4 text-[#00529B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tabular-nums sm:text-3xl">
              {fmtInt.format(s.totalVerifiedDays)}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              / {fmtInt.format(s.totalDailyArchives)} hari
            </span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Auto-Backup Harian:{" "}
            <strong
              className={
                st.autoBackupEnabled ? "text-emerald-700" : "text-rose-700"
              }
            >
              {st.autoBackupEnabled ? "AKTIF (ON)" : "NONAKTIF (OFF)"}
            </strong>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Baris Tersimpan di Drive</span>
            <Database className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-700 tabular-nums sm:text-3xl">
              {fmtInt.format(s.totalArchivedRows)}
            </span>
            <span className="text-xs font-semibold text-slate-500">pesanan</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
            Excel: <strong>{formatBytes(s.totalExcelBytes)}</strong> • Mesin
            Gzip: <strong>{formatBytes(s.totalMachineBytes)}</strong>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Hari Dipindahkan dari Supabase</span>
            <Cloud className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-indigo-700 tabular-nums sm:text-3xl">
              {fmtInt.format(s.totalPurgedDays)}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              hari aman di Drive
            </span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
            Siap dibersihkan (&lt; {s.cutoffDate}):{" "}
            <strong className="text-amber-700">{s.readyToPurgeCount} hari</strong>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Rolling Window &amp; Auto-Purge</span>
            <ShieldCheck className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tabular-nums sm:text-3xl">
              {st.retentionDays} Hari
            </span>
            <span className="text-xs font-semibold text-slate-500">
              terlindungi
            </span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Auto-Hapus Hari Tertua:{" "}
            <strong
              className={
                st.autoPurgeOldestEnabled
                  ? "text-emerald-700"
                  : "text-amber-700"
              }
            >
              {st.autoPurgeOldestEnabled ? "AKTIF (ON)" : "OFF (Aman / Manual)"}
            </strong>
          </div>
        </div>
      </div>

      {/* Browser Arsip */}
      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubView("DAILY")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                subView === "DAILY"
                  ? "bg-[#00529B] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Arsip Harian ({data.dailyArchives.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubView("REGIONS")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                subView === "REGIONS"
                  ? "bg-[#00529B] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <FolderArchive className="h-3.5 w-3.5" />
              <span>
                Kumpulan Per Region (
                {data.regionMonthlyArchives.length +
                  data.regionYearlyArchives.length}
                )
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubView("MASTER")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                subView === "MASTER"
                  ? "bg-[#00529B] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>
                Pusat Data Utama Bulanan &amp; Tahunan (
                {data.nationalMonthlyArchives.length +
                  data.nationalYearlyArchives.length}
                )
              </span>
            </button>
          </div>

          {subView === "REGIONS" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
                {(
                  [
                    { id: "MONTHLY", label: "Bulanan" },
                    { id: "YEARLY", label: "Tahunan" },
                    { id: "DAILY", label: "Harian" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRegionScopeFilter(opt.id)}
                    className={`rounded-md px-2.5 py-0.5 transition ${
                      regionScopeFilter === opt.id
                        ? "bg-white text-[#00529B] shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800"
              >
                <option value="ALL">Semua Region</option>
                {availableRegions.map((rg) => (
                  <option key={rg} value={rg}>
                    {rg}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          {subView === "DAILY" && (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-3 py-3 text-right">Total Pesanan</th>
                  <th className="px-3 py-3 text-right">Log Upload / TemPad</th>
                  <th className="px-3 py-3 text-right">Ukuran Excel / Gzip</th>
                  <th className="px-3 py-3">Status Arsip</th>
                  <th className="px-4 py-3 text-right">File Google Drive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.dailyArchives.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-xs text-slate-400"
                    >
                      Belum ada arsip harian tersimpan di Google Drive. Scheduler
                      otomatis akan mengarsipkan data setiap malam, atau Super
                      Admin dapat memicu Backup Manual dari Panel Admin.
                    </td>
                  </tr>
                ) : (
                  data.dailyArchives.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                        {item.periodKey}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                        {fmtInt.format(item.rowCount)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                        {fmtInt.format(item.uploadLogCount)} upload •{" "}
                        {fmtInt.format(item.tempadLogCount)} TemPad
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                        {formatBytes(item.excelSizeBytes)} /{" "}
                        {formatBytes(item.machineSizeBytes)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{statusPill(item)}</div>
                        {item.status === "FAILED" && item.lastError ? (
                          <div className="mt-1 max-w-md text-[11px] leading-snug text-rose-700">
                            {item.lastError}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {item.excelWebLink && (
                            <a
                              href={item.excelWebLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-bold text-[#00529B] hover:bg-blue-100"
                            >
                              <FileSpreadsheet className="h-3 w-3" />
                              <span>Excel Nasional</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          {item.auditExcelWebLink && (
                            <a
                              href={item.auditExcelWebLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <span>Riwayat Update</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {subView === "REGIONS" && (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-3 py-3">Region</th>
                  <th className="px-3 py-3">Nama File</th>
                  <th className="px-3 py-3 text-right">Baris Data</th>
                  <th className="px-3 py-3 text-right">Ukuran</th>
                  <th className="px-4 py-3 text-right">Google Drive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {regionRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-xs text-slate-400"
                    >
                      Belum ada arsip Region pada filter ini.
                    </td>
                  </tr>
                ) : (
                  regionRows.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                        {item.periodKey}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 font-bold text-[#00529B]">
                          {item.region}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-700">
                        {item.excelFileName || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                        {fmtInt.format(item.rowCount)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                        {formatBytes(item.excelSizeBytes)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {item.excelWebLink ? (
                          <a
                            href={item.excelWebLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-bold text-[#00529B] hover:bg-blue-100"
                          >
                            <span>Buka di Drive</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {subView === "MASTER" && (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Jenis Kumpulan</th>
                  <th className="px-3 py-3">Periode</th>
                  <th className="px-3 py-3">Nama File</th>
                  <th className="px-3 py-3 text-right">Total Baris</th>
                  <th className="px-3 py-3 text-right">Ukuran</th>
                  <th className="px-4 py-3 text-right">Google Drive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  ...data.nationalYearlyArchives,
                  ...data.nationalMonthlyArchives,
                ].length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-xs text-slate-400"
                    >
                      Belum ada file kumpulan Pusat Data Utama Bulanan/Tahunan.
                    </td>
                  </tr>
                ) : (
                  [
                    ...data.nationalYearlyArchives,
                    ...data.nationalMonthlyArchives,
                  ].map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                            item.archiveScope === "NATIONAL_YEARLY"
                              ? "bg-violet-50 text-violet-800"
                              : "bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          {item.archiveScope === "NATIONAL_YEARLY"
                            ? "Pusat Data Tahunan"
                            : "Pusat Data Bulanan"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                        {item.periodKey}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-700">
                        {item.excelFileName || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                        {fmtInt.format(item.rowCount)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                        {formatBytes(item.excelSizeBytes)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {item.excelWebLink ? (
                          <a
                            href={item.excelWebLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-bold text-[#00529B] hover:bg-blue-100"
                          >
                            <FileSpreadsheet className="h-3 w-3" />
                            <span>Buka di Drive</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
