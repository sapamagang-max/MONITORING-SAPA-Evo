"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  ListChecks,
  RefreshCw,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatTanggalIndo, getTodayDateWIB } from "@/lib/utils";
import type {
  DailyUploadTrendItem,
  PicUploadAnalyticsResponse,
  UploadActivityLogRow,
} from "@/types/analytics";

interface UploadRecap7dPanelProps {
  refreshToken?: number;
  todayStr?: string;
}

function shiftIsoDate(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatShortDayLabel(ymd: string, todayYmd: string): string {
  if (ymd === todayYmd) return "Hari Ini";
  const parts = ymd.split("-");
  if (parts.length !== 3) return ymd;
  const dt = new Date(`${ymd}T00:00:00+07:00`);
  if (Number.isNaN(dt.getTime())) return `${parts[2]}/${parts[1]}`;
  const dayName = new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    timeZone: "Asia/Jakarta",
  }).format(dt);
  return `${dayName}, ${parts[2]}/${parts[1]}`;
}

function formatWibClock(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(dt);
}

function slotStatusLabel(status: string): { text: string; cls: string } {
  switch (status) {
    case "PATUH":
      return { text: "Lengkap (>=2x)", cls: "bg-emerald-100 text-emerald-900 border-emerald-400" };
    case "SUDAH_UPDATE":
      return { text: "Sudah Upload", cls: "bg-blue-100 text-[#00529B] border-blue-400" };
    case "MINIM":
      return { text: "1x Upload", cls: "bg-amber-100 text-amber-900 border-amber-400" };
    case "DIGANTIKAN":
      return { text: "Dibackup PIC Lain", cls: "bg-purple-100 text-purple-900 border-purple-400" };
    case "KELEWAT":
      return { text: "Belum Upload", cls: "bg-red-100 text-red-900 border-red-400" };
    case "TERJADWAL":
      return { text: "Menunggu Jadwal", cls: "bg-zinc-100 text-zinc-700 border-zinc-300" };
    default:
      return { text: "—", cls: "bg-zinc-50 text-zinc-400 border-zinc-200" };
  }
}

export function UploadRecap7dPanel({
  refreshToken = 0,
  todayStr,
}: UploadRecap7dPanelProps) {
  const todayYmd = todayStr || getTodayDateWIB();
  const sevenDaysAgoYmd = useMemo(() => shiftIsoDate(todayYmd, -7), [todayYmd]);

  const [data, setData] = useState<PicUploadAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"chart" | "list">("chart");
  const [selectedDate, setSelectedDate] = useState<string>("ALL");
  const [selectedPic, setSelectedPic] = useState<string>("ALL");
  const [copiedSummary, setCopiedSummary] = useState(false);

  const loadRecap = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        dateFrom: sevenDaysAgoYmd,
        dateTo: todayYmd,
      });
      const res = await fetch(`/api/analytics/pic-uploads?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as PicUploadAnalyticsResponse & {
        error?: { reason?: string } | string;
      };
      if (!res.ok || !json.ok) {
        const msg =
          typeof json.error === "string"
            ? json.error
            : json.error?.reason || "Gagal memuat rekap upload PIC.";
        throw new Error(msg);
      }
      setData(json);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat rekap upload PIC."
      );
    } finally {
      setLoading(false);
    }
  }, [sevenDaysAgoYmd, todayYmd]);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({
      dateFrom: sevenDaysAgoYmd,
      dateTo: todayYmd,
    });
    fetch(`/api/analytics/pic-uploads?${qs.toString()}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as PicUploadAnalyticsResponse & {
          error?: { reason?: string } | string;
        };
        if (!res.ok || !json.ok) {
          const msg =
            typeof json.error === "string"
              ? json.error
              : json.error?.reason || "Gagal memuat rekap upload PIC.";
          throw new Error(msg);
        }
        return json;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : "Gagal memuat rekap upload PIC."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sevenDaysAgoYmd, todayYmd, refreshToken]);

  const logs = useMemo(() => data?.recentLogs ?? [], [data]);
  const dailyTrend = useMemo<DailyUploadTrendItem[]>(
    () => data?.dailyUploadTrend ?? [],
    [data]
  );

  // Kelompokkan pengupload aktual per tanggal dari recentLogs
  const uploadersByDate = useMemo(() => {
    const map = new Map<
      string,
      Array<{ nama: string; count: number; jams: string[]; lastAt: string }>
    >();
    const inner = new Map<
      string,
      Map<string, { nama: string; count: number; jams: Set<string>; lastAt: string }>
    >();
    for (const row of logs) {
      const byDate = inner.get(row.tanggal) ?? new Map();
      const picKey = (row.uploadedBy || "-").trim().toUpperCase();
      const existing = byDate.get(picKey) ?? {
        nama: picKey,
        count: 0,
        jams: new Set<string>(),
        lastAt: row.createdAt,
      };
      existing.count += 1;
      if (row.jam) existing.jams.add(row.jam);
      if (row.createdAt > existing.lastAt) existing.lastAt = row.createdAt;
      byDate.set(picKey, existing);
      inner.set(row.tanggal, byDate);
    }
    for (const [tgl, picMap] of inner.entries()) {
      const arr = Array.from(picMap.values())
        .map((x) => ({
          nama: x.nama,
          count: x.count,
          jams: Array.from(x.jams).sort(),
          lastAt: x.lastAt,
        }))
        .sort((a, b) => b.count - a.count || a.nama.localeCompare(b.nama));
      map.set(tgl, arr);
    }
    return map;
  }, [logs]);

  // Daftar PIC yang aktif mengupload dalam rentang Hari Ini + 7 Hari Kebelakang
  const activeUploaders = useMemo(() => {
    const map = new Map<
      string,
      { nama: string; sessions: number; days: Set<string>; totalRows: number; lastAt: string }
    >();
    for (const row of logs) {
      const key = (row.uploadedBy || "-").trim().toUpperCase();
      const cur = map.get(key) ?? {
        nama: key,
        sessions: 0,
        days: new Set<string>(),
        totalRows: 0,
        lastAt: row.createdAt,
      };
      cur.sessions += 1;
      cur.days.add(row.tanggal);
      cur.totalRows += row.totalRows || 0;
      if (row.createdAt > cur.lastAt) cur.lastAt = row.createdAt;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.sessions - a.sessions || a.nama.localeCompare(b.nama)
    );
  }, [logs]);

  const todayLogs = useMemo(
    () => logs.filter((l) => l.tanggal === todayYmd),
    [logs, todayYmd]
  );
  const todayUploaders = uploadersByDate.get(todayYmd) ?? [];
  const todayTrend = dailyTrend.find((d) => d.tanggal === todayYmd) ?? null;

  const filteredLogs = useMemo<UploadActivityLogRow[]>(() => {
    return logs.filter((l) => {
      if (selectedDate === "TODAY" && l.tanggal !== todayYmd) return false;
      if (selectedDate !== "ALL" && selectedDate !== "TODAY" && l.tanggal !== selectedDate) {
        return false;
      }
      if (
        selectedPic !== "ALL" &&
        (l.uploadedBy || "").trim().toUpperCase() !== selectedPic
      ) {
        return false;
      }
      return true;
    });
  }, [logs, selectedDate, selectedPic, todayYmd]);

  const maxDailySessions = useMemo(() => {
    let maxVal = 1;
    for (const d of dailyTrend) {
      if (d.sessions > maxVal) maxVal = d.sessions;
    }
    return maxVal;
  }, [dailyTrend]);

  async function handleCopyRecapText() {
    const lines: string[] = [];
    lines.push(`*REKAP UPDATE DATA MONITORING SAPA*`);
    lines.push(`Periode: ${formatTanggalIndo(sevenDaysAgoYmd)} s/d ${formatTanggalIndo(todayYmd)}`);
    lines.push("");
    lines.push(`*HARI INI (${formatTanggalIndo(todayYmd)}):*`);
    if (todayUploaders.length === 0) {
      lines.push(`• Belum ada PIC yang upload data monitoring hari ini.`);
    } else {
      todayUploaders.forEach((u, i) => {
        lines.push(
          `${i + 1}. *${u.nama}* — ${u.count}x upload (Jam: ${u.jams.join(", ") || "-"} | terakhir ${formatWibClock(u.lastAt)} WIB)`
        );
      });
    }
    lines.push("");
    lines.push(`*7 HARI TERAKHIR (SIAPA YANG SUDAH UPDATE):*`);
    const orderedDays = [...dailyTrend].reverse();
    for (const d of orderedDays) {
      const ups = uploadersByDate.get(d.tanggal) ?? [];
      const whoText =
        ups.length > 0
          ? ups.map((u) => `${u.nama} (${u.count}x)`).join(", ")
          : "Belum ada upload";
      lines.push(
        `• ${formatShortDayLabel(d.tanggal, todayYmd)}: ${d.sessions}x upload — ${whoText}`
      );
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  }

  return (
    <section
      id="rekap-upload-7d"
      className="rounded-2xl border-2 border-zinc-900 bg-white p-3.5 shadow-[4px_4px_0px_#18181B] sm:p-4"
    >
      {/* Header Panel */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-zinc-900 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900 sm:text-base">
              Siapa yang Sudah Update Data Monitoring (Hari Ini &amp; 7 Hari Kebelakang)
            </h2>
            <Badge variant="info">
              {formatTanggalIndo(sevenDaysAgoYmd)} – {formatTanggalIndo(todayYmd)}
            </Badge>
          </div>
          <p className="mt-0.5 text-[11px] font-medium text-zinc-600">
            Rekap cepat PIC peng-upload data monitoring setiap hari &amp; jam tarikan untuk laporan ke atasan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Pilih mode tampilan rekap upload"
            className="inline-flex h-8 items-center rounded-xl border-2 border-zinc-900 bg-zinc-100 p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("chart")}
              className={`inline-flex h-6 items-center gap-1 rounded-lg px-2 text-[11px] font-black transition cursor-pointer ${
                viewMode === "chart"
                  ? "bg-[#00529B] text-white"
                  : "text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              <BarChart3 className="h-3 w-3" />
              <span>Grafik &amp; PIC</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex h-6 items-center gap-1 rounded-lg px-2 text-[11px] font-black transition cursor-pointer ${
                viewMode === "list"
                  ? "bg-[#00529B] text-white"
                  : "text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              <ListChecks className="h-3 w-3" />
              <span>Daftar Log ({filteredLogs.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyRecapText()}
            disabled={!data}
            className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] px-2.5 text-[11px] font-black text-zinc-900 hover:bg-[#FFD100] disabled:opacity-50 cursor-pointer"
          >
            {copiedSummary ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                <span>Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Salin Rekap WA</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void loadRecap()}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-[11px] font-black text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#00529B] ${loading ? "animate-spin" : ""}`} />
            <span>Segarkan</span>
          </button>

          <Link
            href="/analytics/?tab=pic-uploads"
            prefetch={false}
            className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-zinc-900 bg-[#00529B] px-2.5 text-[11px] font-black text-white hover:bg-blue-800"
          >
            <ExternalLink className="h-3 w-3" />
            <span className="hidden sm:inline">Analytics Lengkap</span>
          </Link>
        </div>
      </div>

      {errorMsg ? (
        <div className="mt-3 rounded-xl border-2 border-red-400 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
          {errorMsg}
        </div>
      ) : loading && !data ? (
        <div className="py-8 text-center text-xs font-bold text-zinc-500">
          Memuat daftar PIC update data monitoring (Hari Ini &amp; 7 hari terakhir)...
        </div>
      ) : (
        <div className="mt-3 space-y-3.5">
          {/* Strip Khusus Hari Ini — Langsung Tampak Siapa yang Sudah Update */}
          <div className="rounded-xl border-2 border-zinc-900 bg-[#ECFDF5] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 items-center gap-1 rounded-full border border-emerald-700 bg-emerald-700 px-2.5 text-[11px] font-black text-white">
                  <CheckCircle2 className="h-3 w-3" />
                  HARI INI ({formatTanggalIndo(todayYmd)})
                </span>
                <span className="text-xs font-extrabold text-emerald-950">
                  {todayLogs.length} sesi upload
                  {todayTrend?.jams?.length
                    ? ` • Jam tarikan: ${todayTrend.jams.join(", ")}`
                    : ""}
                </span>
              </div>
              {todayTrend && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <span className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-zinc-800">
                    Jadwal Pagi: <strong>{todayTrend.pagiPic || "-"}</strong>
                  </span>
                  <span className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-zinc-800">
                    Jadwal Siang: <strong>{todayTrend.siangPic || "-"}</strong>
                  </span>
                </div>
              )}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {todayUploaders.length === 0 ? (
                <span className="text-xs font-bold text-amber-900">
                  Belum ada PIC yang melakukan upload data monitoring hari ini.
                </span>
              ) : (
                todayUploaders.map((u) => (
                  <button
                    key={u.nama}
                    type="button"
                    onClick={() => {
                      setSelectedDate("TODAY");
                      setSelectedPic(u.nama);
                      setViewMode("list");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFF8D6] cursor-pointer"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-600" />
                    <span>{u.nama}</span>
                    <span className="rounded bg-emerald-100 px-1.5 py-0.25 text-[10px] font-extrabold text-emerald-900">
                      {u.count}x ({u.jams.join(", ") || "-"})
                    </span>
                    <span className="font-mono text-[10px] font-bold text-zinc-500">
                      @{formatWibClock(u.lastAt)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {viewMode === "chart" ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Grafik Batang Harian (Hari Ini + 7 Hari Kebelakang) */}
              <div className="rounded-xl border-2 border-zinc-900 bg-zinc-50/70 p-3 lg:col-span-7">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-zinc-800">
                    <BarChart3 className="h-3.5 w-3.5 text-[#00529B]" />
                    Grafik Update Harian (Klik hari untuk lihat detail)
                  </span>
                  <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-600">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#00529B]" />
                      Pagi (&lt;17:00)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
                      Siang (&gt;=17:00)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-2 sm:grid-cols-8">
                  {dailyTrend.map((d) => {
                    const ups = uploadersByDate.get(d.tanggal) ?? [];
                    const totalH = Math.max(
                      d.sessions > 0 ? 18 : 4,
                      Math.round((d.sessions / maxDailySessions) * 100)
                    );
                    const pagiPct =
                      d.sessions > 0
                        ? Math.round((d.pagiSessions / d.sessions) * 100)
                        : 0;
                    const isToday = d.tanggal === todayYmd;

                    return (
                      <button
                        key={d.tanggal}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d.tanggal);
                          setSelectedPic("ALL");
                          setViewMode("list");
                        }}
                        title={`${formatTanggalIndo(d.tanggal)}: ${d.sessions}x upload oleh ${ups.map((u) => `${u.nama} (${u.count}x)`).join(", ") || "belum ada"}`}
                        className={`group flex flex-col items-center rounded-xl border p-1.5 text-center transition cursor-pointer ${
                          isToday
                            ? "border-2 border-[#00529B] bg-blue-50/70"
                            : "border-zinc-200 bg-white hover:border-zinc-900 hover:bg-[#FFF8D6]"
                        }`}
                      >
                        <span className="text-[11px] font-black text-zinc-900">
                          {d.sessions}x
                        </span>
                        <div className="my-1 flex h-24 w-7 flex-col justify-end overflow-hidden rounded-md border border-zinc-300 bg-zinc-100">
                          {d.sessions > 0 && (
                            <div
                              style={{ height: `${totalH}%` }}
                              className="flex w-full flex-col justify-end overflow-hidden"
                            >
                              <div
                                style={{ height: `${100 - pagiPct}%` }}
                                className="w-full bg-amber-500"
                              />
                              <div
                                style={{ height: `${pagiPct}%` }}
                                className="w-full bg-[#00529B]"
                              />
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] font-black text-zinc-800">
                          {isToday ? "Hari Ini" : d.tanggal.slice(5).replace("-", "/")}
                        </span>
                        <span
                          className="mt-0.5 line-clamp-2 min-h-[24px] text-[9.5px] font-bold leading-tight text-zinc-600"
                          title={ups.map((u) => u.nama).join(", ")}
                        >
                          {ups.length > 0
                            ? ups.map((u) => u.nama).join(", ")
                            : "Kosong"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ringkasan Per PIC (7 Hari + Hari Ini) */}
              <div className="rounded-xl border-2 border-zinc-900 bg-zinc-50/70 p-3 lg:col-span-5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-zinc-800">
                    <Users className="h-3.5 w-3.5 text-[#00529B]" />
                    Daftar PIC Peng-Upload ({activeUploaders.length} PIC)
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500">
                    Total {logs.length} sesi
                  </span>
                </div>

                {activeUploaders.length === 0 ? (
                  <p className="py-8 text-center text-xs font-bold text-zinc-500">
                    Belum ada riwayat upload dalam 7 hari terakhir.
                  </p>
                ) : (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {activeUploaders.map((u, idx) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (u.sessions / Math.max(1, activeUploaders[0].sessions)) * 100
                        )
                      );
                      return (
                        <button
                          key={u.nama}
                          type="button"
                          onClick={() => {
                            setSelectedPic(u.nama);
                            setSelectedDate("ALL");
                            setViewMode("list");
                          }}
                          className="w-full rounded-lg border border-zinc-300 bg-white p-2 text-left transition hover:border-zinc-900 hover:bg-[#FFF8D6] cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-black text-zinc-900">
                              #{idx + 1} {u.nama}
                            </span>
                            <span className="font-mono text-[11px] font-black text-[#00529B]">
                              {u.sessions}x ({u.days.size} hari)
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                            <div
                              className="h-full rounded-full bg-[#00529B]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[10px] font-semibold text-zinc-500">
                            Total diproses: {u.totalRows.toLocaleString("id-ID")} baris • Terakhir{" "}
                            {u.lastAt.slice(0, 10)} {formatWibClock(u.lastAt)} WIB
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Daftar Log & Jadwal Harian Detail */
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 text-xs font-bold">
                  <Calendar className="h-3.5 w-3.5 text-[#00529B]" />
                  <select
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    aria-label="Filter tanggal log upload"
                    className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold text-zinc-900"
                  >
                    <option value="ALL">Semua Hari (Hari Ini + 7 Hari)</option>
                    <option value="TODAY">Hari Ini Saja ({todayYmd})</option>
                    {[...dailyTrend].reverse().map((d) => (
                      <option key={d.tanggal} value={d.tanggal}>
                        {formatShortDayLabel(d.tanggal, todayYmd)} ({d.sessions}x)
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  value={selectedPic}
                  onChange={(e) => setSelectedPic(e.target.value)}
                  aria-label="Filter nama PIC peng-upload"
                  className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold text-zinc-900"
                >
                  <option value="ALL">Semua PIC ({activeUploaders.length})</option>
                  {activeUploaders.map((u) => (
                    <option key={u.nama} value={u.nama}>
                      {u.nama} ({u.sessions}x)
                    </option>
                  ))}
                </select>

                {(selectedDate !== "ALL" || selectedPic !== "ALL") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate("ALL");
                      setSelectedPic("ALL");
                    }}
                    className="h-8 rounded-lg border border-zinc-300 bg-zinc-100 px-2.5 text-xs font-bold text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                  >
                    Reset Filter
                  </button>
                )}
              </div>

              {/* Ringkasan Jadwal Harian 7 Hari (Pagi & Siang + Aktual) */}
              <div className="overflow-x-auto rounded-xl border-2 border-zinc-900">
                <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                  <thead className="bg-zinc-900 text-[10.5px] font-black uppercase text-white">
                    <tr>
                      <th className="px-2.5 py-2">Tanggal</th>
                      <th className="px-2.5 py-2">Di-upload Oleh (PIC Aktual)</th>
                      <th className="px-2.5 py-2">Jam Tarikan</th>
                      <th className="px-2.5 py-2">Piket Pagi</th>
                      <th className="px-2.5 py-2">Piket Siang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 bg-white">
                    {[...dailyTrend].reverse().map((d) => {
                      const ups = uploadersByDate.get(d.tanggal) ?? [];
                      const pMeta = slotStatusLabel(d.pagiStatus);
                      const sMeta = slotStatusLabel(d.siangStatus);
                      return (
                        <tr
                          key={d.tanggal}
                          className={d.tanggal === todayYmd ? "bg-blue-50/40" : ""}
                        >
                          <td className="whitespace-nowrap px-2.5 py-2 font-black text-zinc-900">
                            {formatShortDayLabel(d.tanggal, todayYmd)}
                            <span className="ml-1.5 text-[10px] font-semibold text-zinc-500">
                              ({d.sessions}x)
                            </span>
                          </td>
                          <td className="px-2.5 py-2">
                            {ups.length === 0 ? (
                              <span className="text-[11px] font-bold text-red-700">
                                Belum ada upload
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {ups.map((u) => (
                                  <span
                                    key={u.nama}
                                    className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-extrabold text-zinc-900"
                                  >
                                    {u.nama}
                                    <span className="text-[#00529B]">({u.count}x)</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-2.5 py-2 font-mono text-[11px] font-bold text-zinc-700">
                            {d.jams.length > 0 ? d.jams.join(", ") : "—"}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2">
                            <span className="font-bold text-zinc-800">
                              {d.pagiPic || "-"}{" "}
                            </span>
                            <span
                              className={`ml-1 inline-block rounded border px-1.5 py-0.25 text-[9.5px] font-black ${pMeta.cls}`}
                            >
                              {pMeta.text}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2">
                            <span className="font-bold text-zinc-800">
                              {d.siangPic || "-"}{" "}
                            </span>
                            <span
                              className={`ml-1 inline-block rounded border px-1.5 py-0.25 text-[9.5px] font-black ${sMeta.cls}`}
                            >
                              {sMeta.text}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Detail Sesi Log Per Jam */}
              {filteredLogs.length > 0 && (
                <div className="max-h-64 overflow-auto rounded-xl border-2 border-zinc-900">
                  <table className="min-w-full divide-y divide-zinc-200 text-left text-[11.5px]">
                    <thead className="sticky top-0 bg-zinc-100 text-[10px] font-black uppercase text-zinc-700">
                      <tr>
                        <th className="px-2.5 py-1.5">Tanggal</th>
                        <th className="px-2.5 py-1.5">Waktu WIB</th>
                        <th className="px-2.5 py-1.5">Jam Tarikan</th>
                        <th className="px-2.5 py-1.5">PIC Peng-Upload</th>
                        <th className="px-2.5 py-1.5">Total / Baru / Update</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 bg-white">
                      {filteredLogs.slice(0, 60).map((log) => (
                        <tr key={log.id} className="hover:bg-zinc-50">
                          <td className="whitespace-nowrap px-2.5 py-1.5 font-bold text-zinc-800">
                            {formatShortDayLabel(log.tanggal, todayYmd)}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-bold text-zinc-600">
                            <Clock className="mr-1 inline h-3 w-3 text-zinc-400" />
                            {formatWibClock(log.createdAt)} WIB
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 font-mono font-black text-[#00529B]">
                            {log.jam} ({log.shiftCode})
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 font-black text-zinc-900">
                            {log.uploadedBy}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-zinc-700">
                            <strong>{log.totalRows.toLocaleString("id-ID")}</strong> • Baru{" "}
                            <span className="font-bold text-emerald-700">
                              +{log.insertedCount.toLocaleString("id-ID")}
                            </span>{" "}
                            • Update{" "}
                            <span className="font-bold text-[#00529B]">
                              {log.updatedCount.toLocaleString("id-ID")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
