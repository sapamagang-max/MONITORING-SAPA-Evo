"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AnalyticsArchivesResponse } from "@/types/analytics";

const fmtInt = new Intl.NumberFormat("id-ID");

function yesterdayWibIso(): string {
  const now = new Date(Date.now() + 7 * 3600 * 1000 - 86400 * 1000);
  return now.toISOString().slice(0, 10);
}

function formatWibDateTime(iso: string | null): string {
  if (!iso) return "Belum pernah berjalan";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DriveArchivePanel() {
  const [data, setData] = useState<AnalyticsArchivesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [runningBackup, setRunningBackup] = useState(false);
  const [runningPurge, setRunningPurge] = useState(false);
  const [resettingStatus, setResettingStatus] = useState(false);

  const [manualDate, setManualDate] = useState<string>(() => yesterdayWibIso());
  const [rebuildRollup, setRebuildRollup] = useState<boolean>(true);
  const [includeYearly, setIncludeYearly] = useState<boolean>(false);

  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "warning" | "info";
    title: string;
    detail?: string;
    actionHint?: string;
  } | null>(null);

  const loadState = useCallback(
    async (silent = false): Promise<AnalyticsArchivesResponse | null> => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch("/api/analytics/archives", { cache: "no-store" });
        const json = (await res.json()) as AnalyticsArchivesResponse;
        if (res.ok && json.ok) {
          setData(json);
          return json;
        }
        return null;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadState();
    });
    return () => {
      cancelled = true;
    };
  }, [loadState]);

  const isBackgroundRunning = data?.settings.lastRunStatus === "RUNNING";

  // Auto-poll setiap 2.5 detik (silent) saat proses backup latar belakang sedang RUNNING
  useEffect(() => {
    if (!isBackgroundRunning) return;
    const timer = window.setInterval(() => {
      void loadState(true).then((fresh) => {
        if (!fresh) return;
        const st = fresh.settings;
        if (st.lastRunStatus === "OK") {
          setFeedback({
            tone: "success",
            title: "Backup ke Google Drive Berhasil!",
            detail: st.lastRunSummary || "Data berhasil diarsipkan ke Pusat_Data_Monitoring.",
          });
        } else if (st.lastRunStatus === "ERROR") {
          setFeedback({
            tone: "error",
            title: fresh.lastDiagnostic?.title || "Backup ke Google Drive Gagal",
            detail:
              fresh.lastDiagnostic?.reason ||
              st.lastRunSummary ||
              "Terjadi kendala saat mengunggah ke Google Drive.",
            actionHint: fresh.lastDiagnostic?.solution,
          });
        }
      });
    }, 2500);
    return () => window.clearInterval(timer);
  }, [isBackgroundRunning, loadState]);

  async function handleResetStuckStatus() {
    setResettingStatus(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/archive/reset-status", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({
          tone: "warning",
          title: json?.error?.title || "Status Belum Bisa Di-reset",
          detail: json?.error?.reason || "Proses backup masih aktif berjalan di server.",
          actionHint: json?.error?.action,
        });
      } else {
        setFeedback({
          tone: "info",
          title: "Status Backup Berhasil Di-reset",
          detail: json.message || "Anda dapat memulai ulang proses backup sekarang.",
        });
      }
      await loadState(true);
    } catch {
      setFeedback({
        tone: "error",
        title: "Gagal Menghubungi Server",
      });
    } finally {
      setResettingStatus(false);
    }
  }

  async function patchSettings(payload: {
    autoBackupEnabled?: boolean;
    autoPurgeOldestEnabled?: boolean;
    retentionDays?: number;
    maxPurgeDaysPerRun?: number;
  }) {
    setSavingSettings(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/archive/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({
          tone: "error",
          title:
            json?.error?.title || "Gagal Menyimpan Pengaturan Arsip",
          detail:
            json?.error?.reason ||
            json?.error?.message ||
            "Terjadi kesalahan saat menyimpan pengaturan.",
          actionHint: json?.error?.action,
        });
        return;
      }
      setFeedback({
        tone: "success",
        title: "Pengaturan Arsip Google Drive Diperbarui",
        detail:
          payload.autoPurgeOldestEnabled === true
            ? "Auto-Hapus Hari Tertua (> 14 hari terverifikasi) kini AKTIF (ON)."
            : payload.autoPurgeOldestEnabled === false
              ? "Auto-Hapus Hari Tertua kini NONAKTIF (OFF)."
              : undefined,
      });
      await loadState();
    } catch {
      setFeedback({
        tone: "error",
        title: "Koneksi Gagal",
        detail: "Tidak dapat menghubungi server untuk menyimpan pengaturan.",
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleRunBackupNow() {
    setRunningBackup(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/archive/run-now", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tanggal: manualDate,
          rebuildRollup,
          includeYearly,
        }),
      });
      const rawText = await res.text();
      let json: Record<string, unknown> | null = null;
      try {
        json = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        json = null;
      }

      if (!res.ok || !json?.ok) {
        const errObj = (json?.error as Record<string, string> | undefined) ?? undefined;
        setFeedback({
          tone: "error",
          title:
            errObj?.title || `Gagal Menjalankan Backup (HTTP ${res.status})`,
          detail:
            errObj?.reason ||
            errObj?.message ||
            (json?.message as string | undefined) ||
            rawText.slice(0, 220) ||
            "Server tidak mengembalikan detail error.",
          actionHint:
            errObj?.action ||
            "Periksa log backend atau status Google Drive di server.",
        });
        await loadState();
        return;
      }

      if (json.started) {
        setFeedback({
          tone: "info",
          title: "Sedang Mengarsipkan ke Google Drive...",
          detail:
            (json.message as string | undefined) ||
            `Mengemas & mengunggah data ${manualDate} ke Pusat_Data_Monitoring (status otomatis ter-update tiap 2,5 detik).`,
        });
      } else {
        setFeedback({
          tone: "success",
          title: "Backup ke Google Drive Berhasil!",
          detail:
            (json.message as string | undefined) ||
            `Data ${manualDate} berhasil diarsipkan ke folder Pusat_Data_Monitoring.`,
        });
      }
      await loadState();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: "Gagal Menghubungi Server",
        detail:
          err instanceof Error
            ? `Koneksi terputus: ${err.message}`
            : "Proses backup manual terputus.",
      });
    } finally {
      setRunningBackup(false);
    }
  }

  async function handlePurgeOldestNow() {
    if (!data) return;
    const ok = window.confirm(
      `Bersihkan maksimal ${data.settings.maxPurgeDaysPerRun} hari TERTUA yang lebih lama dari ${data.summary.cutoffDate}?\n\nSistem tetap menjalankan 3 Lapis Safety Gate (wajib status VERIFIED, verifikasi live file Google Drive tidak di Trash & size > 0, serta jumlah baris cocok). 14 hari terakhir TIDAK AKAN disentuh.`
    );
    if (!ok) return;

    setRunningPurge(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/archive/purge-now", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({
          tone: "error",
          title:
            json?.error?.title || "Gagal Menjalankan Pembersihan Aman",
          detail:
            json?.error?.reason ||
            json?.error?.message ||
            "Terjadi kesalahan saat memeriksa Safety Gate.",
          actionHint: json?.error?.action,
        });
        return;
      }
      const purgedCount = json.report?.purgedDays?.length ?? 0;
      const skippedDays: Array<{ tanggal: string; reason: string }> =
        json.report?.skippedDays ?? [];
      const skippedCount = skippedDays.length;
      setFeedback({
        tone: skippedCount > 0 && purgedCount === 0 ? "warning" : "success",
        title:
          purgedCount > 0
            ? `${purgedCount} Hari Tertua Berhasil Dibersihkan dari Supabase`
            : skippedCount > 0
              ? "Penghapusan Dibatalkan Otomatis oleh Safety Gate"
              : "Tidak Ada Hari Tertua yang Perlu Dihapus",
        detail:
          skippedCount > 0
            ? skippedDays
                .map((d) => `${d.tanggal}: ${d.reason}`)
                .join(" | ")
            : `Batas perlindungan aktif: semua data >= ${json.report?.cutoffDate} tetap aman di database.`,
        actionHint:
          skippedCount > 0
            ? "Jalankan 'Arsipkan ke Drive' ulang pada tanggal di atas atau pulihkan file jika masuk ke Trash Google Drive."
            : undefined,
      });
      await loadState();
    } catch {
      setFeedback({
        tone: "error",
        title: "Gagal Menghubungi Server",
      });
    } finally {
      setRunningPurge(false);
    }
  }

  const st = data?.settings;
  const sm = data?.summary;

  return (
    <Card>
      <CardHeader className="py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-xs uppercase sm:text-sm">
            <HardDrive className="h-4 w-4 text-[#00529B]" />
            <span>
              Pusat Data Google Drive (
              <code>{st?.rootFolderName || "Pusat_Data_Monitoring"}</code>) &amp;
              Auto-Hapus Hari Tertua
            </span>
          </CardTitle>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                data?.driveReady
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-amber-300 bg-amber-50 text-amber-800"
              }`}
            >
              {data?.driveReady ? "Google Drive Aktif" : "Drive Belum Aktif"}
            </span>
            <button
              type="button"
              onClick={() => void loadState()}
              disabled={loading}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2 text-[11px] font-bold text-zinc-700 hover:bg-zinc-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${loading ? "animate-spin" : ""}`}
              />
              <span>Cek</span>
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-0">
        {isBackgroundRunning && st?.lastRunSummary ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#00529B] bg-sky-50 px-3.5 py-2.5 text-xs text-sky-950">
            <div className="flex items-center gap-2 font-bold">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#00529B]" />
              <span>{st.lastRunSummary}</span>
            </div>
            <button
              type="button"
              disabled={resettingStatus}
              onClick={() => void handleResetStuckStatus()}
              className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
            >
              {resettingStatus ? "Memeriksa..." : "Cek / Reset Status"}
            </button>
          </div>
        ) : null}

        {feedback && !isBackgroundRunning ? (
          <AlertBanner
            variant={feedback.tone}
            title={feedback.title}
            description={feedback.detail}
            actionHint={feedback.actionHint}
          />
        ) : null}

        {!feedback && !isBackgroundRunning && data?.lastDiagnostic ? (
          <AlertBanner
            variant="warning"
            title={`Diagnosa Otomatis: ${data.lastDiagnostic.title}`}
            description={`Penyebab: ${data.lastDiagnostic.reason}`}
            actionHint={data.lastDiagnostic.solution}
          />
        ) : null}

        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#00529B]" />
            <span>Memuat status Pusat Data Google Drive...</span>
          </div>
        ) : st && sm ? (
          <>
            {/* 2 Saklar Utama (Auto-Backup & Auto-Purge Hari Tertua) */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* Saklar 1: Auto-Backup */}
              <div className="flex items-start justify-between gap-3 rounded-xl border-2 border-zinc-900 bg-emerald-50/50 p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-black text-zinc-900">
                    <CloudUpload className="h-4 w-4 text-emerald-700" />
                    <span>Auto-Backup Harian ke Google Drive</span>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-zinc-600">
                    Otomatis mengarsipkan 5 Excel Region, Pusat Nasional, Riwayat
                    Update, dan file mesin <code>.jsonl.gz</code> ke{" "}
                    <strong>Pusat_Data_Monitoring</strong> serta memperbarui
                    kumpulan Bulanan/Tahunan.
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-500">
                    Terakhir jalan: {formatWibDateTime(st.lastBackupRunAt)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    void patchSettings({
                      autoBackupEnabled: !st.autoBackupEnabled,
                    })
                  }
                  className={`shrink-0 rounded-xl border-2 border-zinc-900 px-3.5 py-2 text-xs font-black shadow-[2px_2px_0px_#18181B] transition ${
                    st.autoBackupEnabled
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-zinc-200 text-zinc-800 hover:bg-zinc-300"
                  }`}
                >
                  {st.autoBackupEnabled ? "ON" : "OFF"}
                </button>
              </div>

              {/* Saklar 2: Auto-Purge Hari Tertua (> 14 Hari) */}
              <div
                className={`flex items-start justify-between gap-3 rounded-xl border-2 border-zinc-900 p-4 ${
                  st.autoPurgeOldestEnabled
                    ? "bg-amber-50/70"
                    : "bg-zinc-50"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-black text-zinc-900">
                    <ShieldCheck className="h-4 w-4 text-[#00529B]" />
                    <span>
                      Auto-Hapus Hari Tertua (&gt; {st.retentionDays} Hari
                      Terverifikasi)
                    </span>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-zinc-600">
                    Hanya menghapus <strong>hari terlama satu per satu</strong> di
                    luar jendela {st.retentionDays} hari terakhir (sebelum{" "}
                    <strong>{sm.cutoffDate}</strong>), dan{" "}
                    <strong>wajib lolos 3 Safety Gate</strong> (file Drive aktif,
                    tidak di Trash, jumlah baris cocok).
                  </p>
                  <p className="text-[11px] font-bold text-amber-800">
                    Siap dibersihkan sekarang: {sm.readyToPurgeCount} hari
                    {sm.oldestReadyDate
                      ? ` (terlama: ${sm.oldestReadyDate})`
                      : ""}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingSettings || !data.driveReady}
                  onClick={() => {
                    if (!st.autoPurgeOldestEnabled) {
                      const ok = window.confirm(
                        `Aktifkan Auto-Hapus Hari Tertua (> ${st.retentionDays} hari)?\n\nSistem hanya akan menghapus tanggal terlama yang SUDAH terverifikasi aman di Google Drive. Data ${st.retentionDays} hari terakhir selalu terlindungi.`
                      );
                      if (!ok) return;
                    }
                    void patchSettings({
                      autoPurgeOldestEnabled: !st.autoPurgeOldestEnabled,
                    });
                  }}
                  className={`shrink-0 rounded-xl border-2 border-zinc-900 px-3.5 py-2 text-xs font-black shadow-[2px_2px_0px_#18181B] transition disabled:opacity-50 ${
                    st.autoPurgeOldestEnabled
                      ? "bg-[#E31E24] text-white hover:bg-red-700"
                      : "bg-zinc-200 text-zinc-800 hover:bg-zinc-300"
                  }`}
                >
                  {st.autoPurgeOldestEnabled ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            {/* Pengaturan Retensi & Aksi Manual */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-7">
                <div className="text-xs font-black text-zinc-800">
                  Backup Manual ke Google Drive Sekarang
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="h-9 rounded-lg border-2 border-zinc-900 bg-white px-2.5 font-mono text-xs font-bold text-zinc-900"
                  />

                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-zinc-700">
                    <input
                      type="checkbox"
                      checked={rebuildRollup}
                      onChange={(e) => setRebuildRollup(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-zinc-400"
                    />
                    <span>Update Bulanan</span>
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-zinc-700">
                    <input
                      type="checkbox"
                      checked={includeYearly}
                      disabled={!rebuildRollup}
                      onChange={(e) => setIncludeYearly(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-zinc-400 disabled:opacity-40"
                    />
                    <span>+ Tahunan</span>
                  </label>

                  <Button
                    size="sm"
                    disabled={
                      runningBackup ||
                      isBackgroundRunning ||
                      !data.driveReady ||
                      !manualDate
                    }
                    onClick={() => void handleRunBackupNow()}
                  >
                    {runningBackup || isBackgroundRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CloudUpload className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isBackgroundRunning
                        ? "Sedang Mengarsipkan..."
                        : "Arsipkan ke Drive"}
                    </span>
                  </Button>
                </div>
              </div>

              <div className="space-y-2 border-t border-zinc-200 pt-3 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
                <div className="text-xs font-black text-zinc-800">
                  Jendela Retensi &amp; Pembersihan Hari Tertua
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={st.retentionDays}
                    disabled={savingSettings}
                    onChange={(e) =>
                      void patchSettings({
                        retentionDays: Number(e.target.value),
                      })
                    }
                    className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-xs font-bold text-zinc-800"
                  >
                    <option value={14}>Simpan 14 Hari (Minimal)</option>
                    <option value={21}>Simpan 21 Hari</option>
                    <option value={30}>Simpan 30 Hari</option>
                    <option value={60}>Simpan 60 Hari</option>
                    <option value={90}>Simpan 90 Hari</option>
                  </select>

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      runningPurge ||
                      !data.driveReady ||
                      sm.readyToPurgeCount === 0
                    }
                    onClick={() => void handlePurgeOldestNow()}
                  >
                    {runningPurge ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5 text-[#E31E24]" />
                    )}
                    <span>
                      Bersihkan Hari Tertua ({sm.readyToPurgeCount})
                    </span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Ringkasan Statistik & Log Eksekusi Terakhir */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-[11.5px] text-zinc-600">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {fmtInt.format(sm.totalVerifiedDays)} hari terverifikasi
                </span>
                <span>
                  Total arsip:{" "}
                  <strong className="text-zinc-900">
                    {fmtInt.format(sm.totalArchivedRows)} baris
                  </strong>
                </span>
                <span>
                  Sudah dipindahkan dari DB:{" "}
                  <strong className="text-indigo-700">
                    {fmtInt.format(sm.totalPurgedDays)} hari
                  </strong>
                </span>
              </div>

              {st.lastRunSummary ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                  {st.lastRunStatus === "ERROR" ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                  ) : null}
                  {st.lastRunSummary}
                </span>
              ) : null}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
