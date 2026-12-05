"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Database, Loader2, Trash2 } from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import { HELP_CONTENT } from "@/lib/help-content";
import type { FriendlyError } from "@/lib/error-messages";
import { getTodayDateWIB } from "@/lib/utils";

function getDateDaysAgo(days: number): string {
  const today = new Date(`${getTodayDateWIB()}T00:00:00+07:00`);
  today.setDate(today.getDate() - days);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(today);
}

export function CleanupTab() {
  const [beforeDate, setBeforeDate] = useState<string>(() => getDateDaysAgo(7));
  const [totalTickets, setTotalTickets] = useState<number | null>(null);
  const [olderCount, setOlderCount] = useState<number | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [loadingStats, setLoadingStats] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState<FriendlyError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function loadStats(targetDate: string) {
    setLoadingStats(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/cleanup?beforeDate=${encodeURIComponent(targetDate)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }
      setTotalTickets(data.totalTickets ?? 0);
      setOlderCount(data.olderCount ?? 0);
    } catch {
      setError({
        title: "Gagal Memeriksa Storage",
        reason: "Tidak dapat terhubung ke server.",
        action: "Coba muat ulang halaman.",
      });
    } finally {
      setLoadingStats(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/admin/cleanup?beforeDate=${encodeURIComponent(beforeDate)}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (!data.ok) {
          setError(data.error);
          return;
        }
        setError(null);
        setTotalTickets(data.totalTickets ?? 0);
        setOlderCount(data.olderCount ?? 0);
      })
      .catch(() => {
        if (!cancelled) {
          setError({
            title: "Gagal Memeriksa Storage",
            reason: "Tidak dapat terhubung ke server.",
            action: "Coba muat ulang halaman.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStats(false);
      });

    return () => {
      cancelled = true;
    };
  }, [beforeDate]);

  async function handleCleanup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setDeleting(true);

    try {
      const res = await fetch("/api/admin/cleanup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ beforeDate, confirmText }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      setSuccessMsg(
        `Berhasil membersihkan ${(data.deletedCount ?? 0).toLocaleString("id-ID")} baris data lama sebelum ${beforeDate}.`
      );
      setConfirmText("");
      void loadStats(beforeDate);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menghapus data lama.",
        action: "Periksa internet Anda lalu coba lagi.",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-zinc-600">
          Manajemen Data Lama
        </span>
        <InfoPopup content={HELP_CONTENT.adminCleanup} buttonLabel="Info" />
      </div>

      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      {successMsg ? <AlertBanner variant="success" title={successMsg} /> : null}

      <Card>
        <CardHeader className="py-2.5">
          <CardTitle className="flex items-center gap-1.5 text-xs uppercase">
            <Database className="h-3.5 w-3.5 text-[#00529B]" />
            Ringkasan Storage
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border-2 border-zinc-900 bg-white p-4">
              <p className="text-xs font-bold text-zinc-500">Total Tiket di Database</p>
              <p className="mt-1 text-2xl font-black text-zinc-900">
                {loadingStats
                  ? "..."
                  : (totalTickets ?? 0).toLocaleString("id-ID")}{" "}
                <span className="text-sm font-bold text-zinc-500">baris</span>
              </p>
            </div>

            <div className="rounded-xl border-2 border-zinc-900 bg-[#FFD100]/60 p-4">
              <p className="text-xs font-bold text-zinc-800">
                Tiket Sebelum Tanggal {beforeDate}
              </p>
              <p className="mt-1 text-2xl font-black text-zinc-900">
                {loadingStats
                  ? "..."
                  : (olderCount ?? 0).toLocaleString("id-ID")}{" "}
                <span className="text-sm font-bold text-zinc-700">baris</span>
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCleanup}
            className="space-y-2.5 rounded-lg border-2 border-zinc-900 bg-[#FFE4E6] p-3"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-900">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#E31E24]" />
              <span>Data terhapus permanen. Data hari ini tetap aman.</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="date"
                value={beforeDate}
                onChange={(e) => {
                  setLoadingStats(true);
                  setBeforeDate(e.target.value);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
              />

              <input
                type="text"
                placeholder="Ketik HAPUS"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 font-mono text-xs font-bold"
              />

              <Button
                type="submit"
                variant="danger"
                size="sm"
                disabled={
                  deleting ||
                  confirmText !== "HAPUS" ||
                  (olderCount ?? 0) === 0
                }
                className="h-8 w-full"
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Hapus Data Lama
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
