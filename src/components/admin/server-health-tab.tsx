"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";

interface SystemMemoryInfo {
  rssBytes: number | null;
  rssMb: number | null;
  peakRssBytes: number | null;
  peakRssMb: number | null;
  limitBytes: number | null;
  limitMb: number | null;
  usagePct: number | null;
  status: "OK" | "WARNING" | "CRITICAL" | "UNKNOWN";
}

interface SystemLogEntry {
  id: number;
  timestamp: string;
  timestampWib: string;
  level: "ERROR" | "WARN" | "INFO" | string;
  target: string;
  message: string;
}

interface SystemHealthPayload {
  ok: boolean;
  serverTimeWib: string;
  startedAt: string;
  uptimeSeconds: number;
  appMode: string;
  memory: SystemMemoryInfo;
  railway: {
    serviceName: string | null;
    environment: string | null;
    deploymentId: string | null;
    replicaId: string | null;
    gitCommitSha: string | null;
    gitBranch: string | null;
    publicDomain: string | null;
  };
  database: {
    healthy: boolean;
    lastError: string | null;
    poolSize: number;
    poolIdle: number;
    poolMax: number;
  };
  cache: {
    ticketsCached: number;
    daysCached: number;
    masterTokoCount: number;
    branchesCount: number;
    usersCount: number;
    diskCacheActive: boolean;
    egressSaver: {
      ticketFullFetches: number;
      ticketDeltaFetches: number;
      ticketHeaderSkips: number;
      proofFullFetches: number;
      proofHeaderSkips: number;
      storesFullFetches: number;
      storesHeaderSkips: number;
      storesDiskLoads: number;
    };
  };
  workers: {
    googleDriveReady: boolean;
    googleSheets: {
      enabled?: boolean;
      lastSuccessAt?: string | null;
      lastError?: string | null;
      totalSyncs?: number;
      spreadsheetId?: string | null;
    } | null;
    archive: {
      autoBackupEnabled: boolean;
      autoBackupHourWib: number;
      autoPurgeEnabled: boolean;
      lastRunAt: string | null;
      lastRunStatus: string | null;
      lastRunMessage: string | null;
    } | null;
  };
  logStats: {
    totalErrors: number;
    totalWarnings: number;
    bufferedEntries: number;
  };
  logs: SystemLogEntry[];
}

function formatUptime(secs: number): string {
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}h`);
  if (h > 0 || d > 0) parts.push(`${h}j`);
  if (m > 0 || h > 0 || d > 0) parts.push(`${m}m`);
  parts.push(`${s}d`);
  return parts.join(" ");
}

export function ServerHealthTab() {
  const [data, setData] = useState<SystemHealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [levelFilter, setLevelFilter] = useState<"ALL" | "ERROR" | "WARN" | "INFO">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchHealth = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/admin/system-health?limit=150", {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(
          json?.error?.reason || json?.error?.title || "Gagal memuat status server."
        );
      }
      setData(json as SystemHealthPayload);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menghubungi server backend."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth(false);
  }, [fetchHealth]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchHealth(true);
      }
    }, 10_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, fetchHealth]);

  const filteredLogs = useMemo(() => {
    const list = data?.logs ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((entry) => {
      if (levelFilter !== "ALL" && entry.level !== levelFilter) return false;
      if (q) {
        const hay = `${entry.level} ${entry.target} ${entry.message} ${entry.timestampWib}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.logs, levelFilter, searchQuery]);

  if (loading && !data) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-8">
        <Loader2 className="h-7 w-7 animate-spin text-[#00529B]" />
        <p className="text-xs font-bold text-zinc-600">
          Memuat telemetri server Railway &amp; log error...
        </p>
      </div>
    );
  }

  const mem = data?.memory;
  const usagePct = mem?.usagePct ?? 0;
  const memBarColor =
    mem?.status === "CRITICAL"
      ? "bg-[#E31E24]"
      : mem?.status === "WARNING"
        ? "bg-amber-500"
        : "bg-emerald-600";

  return (
    <div className="space-y-4">
      {/* Header Kontrol */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#00529B] px-2.5 py-0.5 text-[11px] font-black uppercase text-white">
              <Server className="h-3.5 w-3.5" />
              Monitor Server &amp; Railway
            </span>
            {data?.railway.serviceName && (
              <span className="rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-800">
                {data.railway.serviceName}
              </span>
            )}
            {data?.railway.gitCommitSha && (
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#00529B]">
                commit {data.railway.gitCommitSha.slice(0, 7)}
              </span>
            )}
          </div>
          <p className="text-xs font-medium text-zinc-600">
            Pantau pemakaian RAM container Railway (anti-OOM), koneksi DB Supabase, status Auto-Backup Drive / Google Sheets, serta log Error &amp; Warning real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-zinc-300 bg-zinc-50 px-3 text-xs font-bold text-zinc-800">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="h-3.5 w-3.5 rounded text-[#00529B]"
            />
            <span>Auto 10 dtk</span>
          </label>
          <button
            type="button"
            onClick={() => void fetchHealth(true)}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3.5 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#F2C600] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <AlertBanner
          variant="error"
          title="Gagal Memuat Monitor Server"
          description={errorMsg}
        />
      )}

      {data && (
        <>
          {/* Kartu Metrik Utama */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {/* 1. RAM Container Railway */}
            <div className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase text-zinc-600">
                  <Cpu className="h-4 w-4 text-[#00529B]" />
                  Memori RAM Container
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    mem?.status === "CRITICAL"
                      ? "bg-red-100 text-red-800"
                      : mem?.status === "WARNING"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {mem?.status ?? "UNKNOWN"}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-black text-zinc-900">
                {mem?.rssMb !== null && mem?.rssMb !== undefined
                  ? `${mem.rssMb} MB`
                  : "N/A (Non-Linux)"}
                {mem?.limitMb ? (
                  <span className="text-xs font-bold text-zinc-500">
                    {" "}
                    / {mem.limitMb} MB
                  </span>
                ) : null}
              </p>
              {mem?.usagePct !== null && mem?.usagePct !== undefined && (
                <div className="mt-2 space-y-1">
                  <div className="h-2.5 w-full overflow-hidden rounded-full border border-zinc-900 bg-zinc-100">
                    <div
                      className={`h-full transition-all ${memBarColor}`}
                      style={{ width: `${Math.min(100, usagePct)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10.5px] font-bold text-zinc-600">
                    <span>Terpakai: {usagePct}%</span>
                    {mem.peakRssMb ? <span>Puncak: {mem.peakRssMb} MB</span> : null}
                  </div>
                </div>
              )}
              <p className="mt-2 text-[10.5px] font-semibold text-zinc-500">
                Guard Anti-OOM aktif di ≥75% (Rollup Excel otomatis mode Summary-Only).
              </p>
            </div>

            {/* 2. Uptime & Status */}
            <div className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase text-zinc-600">
                  <Clock className="h-4 w-4 text-emerald-700" />
                  Uptime &amp; Runtime
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                  ONLINE
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-black text-zinc-900">
                {formatUptime(data.uptimeSeconds)}
              </p>
              <div className="mt-2 space-y-0.5 text-[11px] font-semibold text-zinc-600">
                <p>Mode: <strong className="uppercase text-zinc-900">{data.appMode}</strong></p>
                <p>Waktu Server: <strong className="text-zinc-900">{data.serverTimeWib}</strong></p>
                {data.railway.environment && (
                  <p>Env Railway: <strong className="text-zinc-900">{data.railway.environment}</strong></p>
                )}
              </div>
            </div>

            {/* 3. Database Pool & RAM Cache */}
            <div className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase text-zinc-600">
                  <Database className="h-4 w-4 text-[#00529B]" />
                  DB Pool &amp; RAM Cache
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    data.database.healthy
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  {data.database.healthy ? "SEHAT" : "GANGGUAN"}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-black text-zinc-900">
                {data.database.poolSize} / {data.database.poolMax}
                <span className="text-xs font-bold text-zinc-500">
                  {" "}
                  koneksi ({data.database.poolIdle} idle)
                </span>
              </p>
              <div className="mt-2 space-y-0.5 text-[11px] font-semibold text-zinc-600">
                <p>
                  RAM Tiket: <strong className="text-zinc-900">{data.cache.ticketsCached.toLocaleString("id-ID")}</strong> ({data.cache.daysCached} hari)
                </p>
                <p>
                  Master Toko: <strong className="text-zinc-900">{data.cache.masterTokoCount.toLocaleString("id-ID")}</strong> • Disk: {data.cache.diskCacheActive ? "Aktif" : "Nonaktif"}
                </p>
              </div>
            </div>

            {/* 4. Ringkasan Error & Warning */}
            <div className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase text-zinc-600">
                  <ShieldAlert className="h-4 w-4 text-[#E31E24]" />
                  Error &amp; Warning Server
                </span>
                <Activity className="h-4 w-4 text-zinc-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-4">
                <div>
                  <p className="font-mono text-2xl font-black text-[#E31E24]">
                    {data.logStats.totalErrors}
                  </p>
                  <p className="text-[10.5px] font-bold text-zinc-500">Error</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-black text-amber-700">
                    {data.logStats.totalWarnings}
                  </p>
                  <p className="text-[10.5px] font-bold text-zinc-500">Warning</p>
                </div>
              </div>
              {data.database.lastError ? (
                <p className="mt-2 truncate text-[10.5px] font-bold text-red-700" title={data.database.lastError}>
                  DB Err: {data.database.lastError}
                </p>
              ) : (
                <p className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Tidak ada error DB terakhir
                </p>
              )}
            </div>
          </div>

          {/* Status Background Workers (Archive Drive & Google Sheets) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-zinc-900">
                  <HardDrive className="h-4 w-4 text-[#00529B]" />
                  Worker Auto-Backup Google Drive
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    data.workers.archive?.lastRunStatus === "ERROR"
                      ? "bg-red-100 text-red-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {data.workers.archive?.lastRunStatus || "SIAP"}
                </span>
              </div>
              <div className="mt-2 space-y-1 text-xs font-medium text-zinc-700">
                <p>
                  Jadwal Auto-Backup:{" "}
                  <strong>
                    {data.workers.archive?.autoBackupEnabled
                      ? `Aktif (pukul ${String(data.workers.archive.autoBackupHourWib).padStart(2, "0")}:00 WIB)`
                      : "Nonaktif"}
                  </strong>
                </p>
                <p>
                  Pesan Terakhir:{" "}
                  <strong className="text-zinc-900">
                    {data.workers.archive?.lastRunMessage || "-"}
                  </strong>
                </p>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-zinc-900">
                  <Activity className="h-4 w-4 text-[#107C41]" />
                  Worker Google Sheets Live (2 Hari)
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    data.workers.googleSheets?.lastError
                      ? "bg-red-100 text-red-800"
                      : data.workers.googleSheets?.enabled
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-zinc-100 text-zinc-600"
                  }`}
                >
                  {data.workers.googleSheets?.enabled ? "AKTIF" : "NONAKTIF"}
                </span>
              </div>
              <div className="mt-2 space-y-1 text-xs font-medium text-zinc-700">
                <p>
                  Total Sync Sukses:{" "}
                  <strong>{data.workers.googleSheets?.totalSyncs ?? 0}x</strong>
                </p>
                {data.workers.googleSheets?.lastError ? (
                  <p className="font-bold text-red-700">
                    Error Terakhir: {data.workers.googleSheets.lastError}
                  </p>
                ) : (
                  <p className="text-emerald-800 font-semibold">
                    Sinkronisasi terakhir berjalan normal.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Live Log Error, Warning & Event Server */}
          <div className="overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[3px_3px_0px_#18181B]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-[#FFF8D6] px-4 py-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-zinc-900" />
                <h3 className="text-xs font-black uppercase text-zinc-900 sm:text-sm">
                  Log Live Server Railway ({filteredLogs.length} / {data.logs.length} entri terakhir)
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(["ALL", "ERROR", "WARN", "INFO"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`h-7 rounded-lg border-2 px-2.5 text-[11px] font-black transition ${
                      levelFilter === lvl
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
                    }`}
                  >
                    {lvl === "ALL" ? "Semua" : lvl}
                  </button>
                ))}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari log..."
                    className="h-7 w-44 rounded-lg border-2 border-zinc-300 bg-white pl-7 pr-2 text-xs font-semibold text-zinc-900 focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="max-h-[420px] divide-y divide-zinc-200 overflow-y-auto bg-zinc-950 p-2 font-mono text-[11.5px] text-zinc-100">
              {filteredLogs.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-10 text-zinc-400">
                  <AlertTriangle className="h-4 w-4" />
                  <span>Tidak ada log untuk filter saat ini.</span>
                </div>
              ) : (
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-start gap-2 px-2 py-1.5 hover:bg-zinc-900"
                  >
                    <span className="shrink-0 text-zinc-400">
                      {log.timestampWib}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.25 text-[10px] font-black ${
                        log.level === "ERROR"
                          ? "bg-red-600 text-white"
                          : log.level === "WARN"
                            ? "bg-amber-400 text-zinc-950"
                            : "bg-sky-700 text-white"
                      }`}
                    >
                      {log.level}
                    </span>
                    <span className="shrink-0 text-emerald-400">
                      {log.target}
                    </span>
                    <span className="min-w-0 flex-1 break-words text-zinc-100">
                      {log.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
