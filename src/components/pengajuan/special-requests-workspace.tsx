"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FolderTree,
  Image as ImageIcon,
  Inbox,
  Loader2,
  PackageCheck,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { parseTicketUpdateSource } from "@/lib/ticket-source";
import { formatJamColon, formatTanggalIndo, getTodayDateWIB } from "@/lib/utils";
import type {
  SessionUser,
  SpecialRequestItem,
  SpecialRequestSummary,
} from "@/types/database";

type KindFilter = "ALL" | "REQ_BATAL" | "TIDAK_BISA_POD";
type StateFilter = "ALL" | "PENDING" | "PROCESSED";

interface SpecialRequestsWorkspaceProps {
  user: SessionUser;
}

const EMPTY_SUMMARY: SpecialRequestSummary = {
  reqBatalPending: 0,
  reqBatalDone: 0,
  reqBatalTotal: 0,
  tidakPodPending: 0,
  tidakPodDone: 0,
  tidakPodTotal: 0,
  totalPending: 0,
  totalAll: 0,
};

function formatTimeWib(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

function getCurrentWibClock(): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date());
}

export function SpecialRequestsWorkspace({
  user,
}: SpecialRequestsWorkspaceProps) {
  const searchParams = useSearchParams();
  const initialKindParam = (searchParams.get("kind") ?? "").toUpperCase();
  const initialKind: KindFilter =
    initialKindParam === "REQ_BATAL" || initialKindParam === "TIDAK_BISA_POD"
      ? initialKindParam
      : "ALL";

  const [tanggal, setTanggal] = useState<string>(() => getTodayDateWIB());
  const [includeYesterday, setIncludeYesterday] = useState(true);
  const [kindFilter, setKindFilter] = useState<KindFilter>(initialKind);
  const [stateFilter, setStateFilter] = useState<StateFilter>("ALL");
  const [picFilter, setPicFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [summary, setSummary] = useState<SpecialRequestSummary>(EMPTY_SUMMARY);
  const [items, setItems] = useState<SpecialRequestItem[]>([]);
  const [activePics, setActivePics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSyncLabel, setLastSyncLabel] = useState<string>("");
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [processingId, setProcessingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [previewProofItem, setPreviewProofItem] =
    useState<SpecialRequestItem | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const showToast = useCallback(
    (message: string, tone: "success" | "error" = "success") => {
      setToast({ message, tone });
      window.setTimeout(() => {
        setToast((cur) => (cur?.message === message ? null : cur));
      }, 3500);
    },
    []
  );

  const fetchData = useCallback(
    async (opts?: { silent?: boolean; fresh?: boolean }) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (opts?.silent) setRefreshing(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams({
          tanggal,
          includeYesterday: includeYesterday ? "1" : "0",
          kind: kindFilter,
          state: stateFilter,
          pic: picFilter,
        });
        if (searchQuery.trim()) {
          params.set("q", searchQuery.trim());
        }
        if (opts?.fresh) {
          params.set("fresh", "1");
        }

        const res = await fetch(`/api/special-requests?${params.toString()}`, {
          cache: "no-store",
          signal: ctrl.signal,
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(
            data?.error?.reason ||
              data?.error?.title ||
              "Gagal memuat data pengajuan AC/AM."
          );
        }
        setSummary(data.summary ?? EMPTY_SUMMARY);
        setItems(Array.isArray(data.items) ? data.items : []);
        if (Array.isArray(data.activePics)) {
          setActivePics(data.activePics);
        }
        setErrorMsg(null);
        setLastSyncLabel(getCurrentWibClock());
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Gagal memuat data pengajuan AC/AM."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tanggal, includeYesterday, kindFilter, stateFilter, picFilter, searchQuery]
  );

  // Initial + filter change fetch
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchData({ silent: items.length > 0 });
    }, 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchData]);

  // Real-time SSE push dari Rust Railway (plus fallback polling 25 detik jika SSE terputus)
  useEffect(() => {
    if (!autoRefresh) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/events/stream");
      es.addEventListener("update", () => {
        if (document.visibilityState === "visible") {
          void fetchData({ silent: true, fresh: false });
        }
      });
    } catch {
      // Abaikan jika browser tidak mendukung EventSource
    }
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchData({ silent: true, fresh: true });
      }
    }, 25_000);
    return () => {
      es?.close();
      window.clearInterval(interval);
    };
  }, [autoRefresh, fetchData]);

  async function handleProcess(
    item: SpecialRequestItem,
    action: "MARK_SUDAH_BATAL" | "MARK_SUDAH_DIKIRIM" | "REOPEN"
  ) {
    setProcessingId(item.id);
    try {
      const res = await fetch(`/api/special-requests/${item.id}/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(
          data?.error?.reason ||
            data?.error?.title ||
            "Gagal memproses status pengajuan."
        );
      }

      const nextStatus: string = data.status;
      showToast(
        `${item.shipment} diperbarui menjadi "${nextStatus}" oleh ${user.nama}.`
      );
      await fetchData({ silent: true, fresh: false });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal memproses pesanan.",
        "error"
      );
    } finally {
      setProcessingId(null);
    }
  }

  function handleCopyShipment(item: SpecialRequestItem) {
    navigator.clipboard?.writeText(item.shipment).catch(() => {});
    setCopiedId(item.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === item.id ? null : cur));
    }, 1200);
  }

  const totalDone = summary.reqBatalDone + summary.tidakPodDone;

  const picOptions = useMemo(() => {
    const set = new Set<string>(activePics);
    for (const item of items) {
      if (item.pic?.trim()) set.add(item.pic.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"));
  }, [activePics, items]);

  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 sm:px-6">
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border-2 border-zinc-900 px-4 py-2.5 text-xs font-extrabold shadow-[3px_3px_0px_#18181B] sm:text-sm ${
            toast.tone === "error"
              ? "bg-[#E31E24] text-white"
              : "bg-emerald-700 text-white"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header Halaman */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#E31E24] px-2.5 py-0.5 text-xs font-black uppercase text-white">
              <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
              Semua PIC
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-black text-emerald-800">
              <span
                className={`h-2 w-2 rounded-full bg-emerald-600 ${
                  autoRefresh ? "animate-pulse" : ""
                }`}
              />
              {autoRefresh ? "Real-Time Live (10 dtk)" : "Auto-Refresh Dijeda"}
            </span>
            {lastSyncLabel && (
              <span className="text-xs font-bold text-zinc-500">
                Sync {lastSyncLabel} WIB
              </span>
            )}
          </div>
          <h1 className="mt-1.5 text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
            Pengajuan AC / AM — REQ BATAL &amp; Tidak Bisa POD
          </h1>
          <p className="mt-0.5 text-xs font-semibold text-zinc-600 sm:text-sm">
            Pantau &amp; proses pengajuan dari TemPad-SAPA AC/AM secara real-time.
            Status otomatis berubah ke <strong>Sudah Batal</strong> atau{" "}
            <strong>Sudah Dikirim</strong> saat diproses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            aria-pressed={autoRefresh}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3 text-xs font-black transition ${
              autoRefresh
                ? "bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                : "bg-white text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{autoRefresh ? "Live ON" : "Live OFF"}</span>
          </button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => void fetchData({ silent: true, fresh: true })}
            disabled={refreshing}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Segarkan</span>
          </Button>

          <Link href="/monitoring/" prefetch={false}>
            <Button size="sm">
              <Activity className="h-3.5 w-3.5" />
              <span>Monitoring Utama</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Kartu Ringkasan KPI */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setKindFilter("ALL");
            setStateFilter("PENDING");
          }}
          className={`flex flex-col justify-between rounded-2xl border-2 border-zinc-900 p-4 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
            kindFilter === "ALL" && stateFilter === "PENDING"
              ? "bg-[#FFD100] text-zinc-900"
              : "bg-white text-zinc-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wide text-zinc-700">
              Menunggu Proses
            </span>
            <Clock className="h-4 w-4 text-[#E31E24]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black">
              {summary.totalPending.toLocaleString("id-ID")}
            </span>
            <span className="text-xs font-bold text-zinc-600">
              dari {summary.totalAll.toLocaleString("id-ID")} pengajuan
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setKindFilter("REQ_BATAL");
            setStateFilter("ALL");
          }}
          className={`flex flex-col justify-between rounded-2xl border-2 border-zinc-900 p-4 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
            kindFilter === "REQ_BATAL"
              ? "bg-[#FFE4E6] text-zinc-900"
              : "bg-white text-zinc-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wide text-[#B91C1C]">
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              REQ BATAL
            </span>
            <span className="rounded-md bg-[#E31E24] px-2 py-0.5 font-mono text-[11px] font-black text-white">
              {summary.reqBatalPending} pending
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-black">
              {summary.reqBatalTotal.toLocaleString("id-ID")}
            </span>
            <span className="text-xs font-extrabold text-purple-800">
              Sudah Batal: {summary.reqBatalDone}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setKindFilter("TIDAK_BISA_POD");
            setStateFilter("ALL");
          }}
          className={`flex flex-col justify-between rounded-2xl border-2 border-zinc-900 p-4 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
            kindFilter === "TIDAK_BISA_POD"
              ? "bg-[#FEF3C7] text-zinc-900"
              : "bg-white text-zinc-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wide text-amber-900">
              <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Tidak Bisa POD
            </span>
            <span className="rounded-md bg-amber-600 px-2 py-0.5 font-mono text-[11px] font-black text-white">
              {summary.tidakPodPending} pending
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-black">
              {summary.tidakPodTotal.toLocaleString("id-ID")}
            </span>
            <span className="text-xs font-extrabold text-emerald-800">
              Sudah Dikirim: {summary.tidakPodDone}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setKindFilter("ALL");
            setStateFilter("PROCESSED");
          }}
          className={`flex flex-col justify-between rounded-2xl border-2 border-zinc-900 p-4 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
            stateFilter === "PROCESSED"
              ? "bg-emerald-100 text-zinc-900"
              : "bg-white text-zinc-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wide text-emerald-800">
              Sudah Diproses
            </span>
            <CheckCircle2
              className="h-4 w-4 text-emerald-700"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-900">
              {totalDone.toLocaleString("id-ID")}
            </span>
            <span className="text-xs font-bold text-zinc-600">
              ({summary.reqBatalDone} Batal • {summary.tidakPodDone} Kirim)
            </span>
          </div>
        </button>
      </div>

      {/* Bar Filter */}
      <search className="rounded-2xl border-2 border-zinc-900 bg-white p-3.5 shadow-[3px_3px_0px_#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Tab Jenis & Status */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: `Semua (${summary.totalAll})` },
                { id: "REQ_BATAL", label: `REQ BATAL (${summary.reqBatalTotal})` },
                {
                  id: "TIDAK_BISA_POD",
                  label: `Tidak Bisa POD (${summary.tidakPodTotal})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKindFilter(tab.id)}
                className={`h-9 rounded-xl border-2 px-3 text-xs font-black transition ${
                  kindFilter === tab.id
                    ? "border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
                    : "border-zinc-300 bg-zinc-50 text-zinc-700 hover:border-zinc-900 hover:bg-[#FFF8D6]"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <div className="mx-1 hidden h-6 w-px bg-zinc-300 sm:block" />

            {(
              [
                { id: "ALL", label: "Semua Status" },
                { id: "PENDING", label: "Menunggu Proses" },
                { id: "PROCESSED", label: "Sudah Diproses" },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStateFilter(st.id)}
                className={`h-9 rounded-xl border-2 px-3 text-xs font-bold transition ${
                  stateFilter === st.id
                    ? "border-zinc-900 bg-[#FFD100] text-zinc-900"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-900"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Kanan: Tanggal, Kemarin, PIC, Cari */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-2.5 text-xs font-bold text-zinc-900">
              <Calendar className="h-3.5 w-3.5 text-[#00529B]" aria-hidden="true" />
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                aria-label="Pilih tanggal pengajuan"
                className="bg-transparent font-bold focus:outline-none"
              />
            </label>

            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-zinc-300 bg-white px-2.5 text-xs font-bold text-zinc-800 hover:border-zinc-900">
              <input
                type="checkbox"
                checked={includeYesterday}
                onChange={(e) => setIncludeYesterday(e.target.checked)}
                className="h-4 w-4 accent-[#00529B]"
              />
              <span>+ Kemarin</span>
            </label>

            <select
              value={picFilter}
              onChange={(e) => setPicFilter(e.target.value)}
              aria-label="Filter PIC"
              className="h-9 rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold text-zinc-900 focus:outline-none"
            >
              <option value="ALL">Semua PIC</option>
              <option value={user.nama}>PIC Saya ({user.nama})</option>
              {picOptions
                .filter((p) => p.toUpperCase() !== user.nama.toUpperCase())
                .map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
            </select>

            <div className="relative w-52 sm:w-60">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari shipment / toko / AC..."
                aria-label="Cari shipment, kode toko, atau nama AC/AM"
                className="h-9 w-full rounded-xl border-2 border-zinc-900 bg-white pl-8 pr-2.5 text-xs font-bold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </search>

      {errorMsg && (
        <AlertBanner
          variant="error"
          title="Gagal Memuat Data Pengajuan"
          description={errorMsg}
          actionHint="Tekan tombol Segarkan untuk mencoba ulang."
        />
      )}

      {/* Tabel Data Pengajuan Real-Time */}
      <div className="overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-[#FFFDF5] px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-black text-zinc-900">
            <span>
              Daftar Pengajuan ({items.length.toLocaleString("id-ID")} pesanan)
            </span>
            <span className="font-bold text-zinc-500">
              • {formatTanggalIndo(tanggal)}
              {includeYesterday ? " + Kemarin" : ""}
            </span>
          </div>
          {refreshing && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00529B]">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              Memperbarui...
            </span>
          )}
        </div>

        {loading && items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#00529B]" />
            <p className="text-sm font-bold text-zinc-600">
              Memuat pengajuan REQ BATAL &amp; Tidak Bisa POD...
            </p>
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <Inbox
              className="mx-auto h-10 w-10 text-zinc-300"
              aria-hidden="true"
            />
            <p className="mt-2 text-base font-black text-zinc-900">
              Belum ada pengajuan yang cocok dengan filter ini
            </p>
            <p className="mt-1 text-xs font-semibold text-zinc-500">
              Setiap pengajuan <strong>REQ BATAL</strong> atau{" "}
              <strong>BARANG SUDAH DITERIMA TIDAK BISA POD</strong> dari
              TemPad-SAPA AC/AM akan langsung tampil di sini secara real-time.
            </p>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Tabel pengajuan REQ BATAL dan Barang Diterima Tidak Bisa POD"
            className="overflow-x-auto"
          >
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-zinc-900 bg-zinc-900 text-[11px] font-black uppercase tracking-wide text-white">
                  <th className="px-3.5 py-3">Jenis &amp; Status</th>
                  <th className="px-3.5 py-3">Shipment &amp; Konsumen</th>
                  <th className="px-3.5 py-3">Toko &amp; Cabang</th>
                  <th className="px-3.5 py-3">AC / AM &amp; PIC</th>
                  <th className="px-3.5 py-3">Kategori &amp; Kendala</th>
                  <th className="px-3.5 py-3">Update Terakhir</th>
                  <th className="px-3.5 py-3 text-right">Aksi Proses PIC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {items.map((item) => {
                  const isReqBatal = item.request_kind === "REQ_BATAL";
                  const isBusy = processingId === item.id;
                  const updSrc = parseTicketUpdateSource(item.updated_by);

                  return (
                    <tr
                      key={`${item.tanggal}-${item.id}`}
                      className={`transition-colors hover:bg-[#FFFDF5] ${
                        item.is_processed
                          ? "bg-emerald-50/35"
                          : item.is_yesterday
                            ? "bg-amber-50/35"
                            : "bg-white"
                      }`}
                    >
                      {/* Kolom 1: Jenis Pengajuan & Badge Status Proses */}
                      <td className="px-3.5 py-3 align-top">
                        <div className="flex flex-col items-start gap-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {isReqBatal ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-red-900 bg-[#E31E24] px-2 py-0.5 text-[10px] font-black text-white">
                                <Ban className="h-3 w-3" aria-hidden="true" />
                                REQ BATAL
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-900 bg-amber-600 px-2 py-0.5 text-[10px] font-black text-white">
                                <PackageCheck
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                TIDAK BISA POD
                              </span>
                            )}

                            {item.is_yesterday && (
                              <span className="inline-flex items-center rounded border border-amber-500 bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-950">
                                Kemarin
                              </span>
                            )}
                          </div>

                          {/* Penanda Khusus Status Diproses / Menunggu */}
                          {item.is_processed ? (
                            isReqBatal ? (
                              <span className="inline-flex items-center gap-1 rounded-full border-2 border-purple-900 bg-purple-700 px-2.5 py-0.5 text-[10px] font-black text-white shadow-2xs">
                                <CheckCircle2
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Sudah Batal
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border-2 border-emerald-900 bg-emerald-700 px-2.5 py-0.5 text-[10px] font-black text-white shadow-2xs">
                                <Truck className="h-3 w-3" aria-hidden="true" />
                                Sudah Dikirim
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-600 bg-amber-100 px-2.5 py-0.5 text-[10px] font-black text-amber-950">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              Menunggu Proses
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Kolom 2: Shipment & Konsumen */}
                      <td className="px-3.5 py-3 align-top">
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-xs font-black text-zinc-900">
                            {item.shipment}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyShipment(item)}
                            title="Salin nomor shipment"
                            aria-label={`Salin ${item.shipment}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-zinc-50 text-zinc-500 hover:border-zinc-900 hover:text-zinc-900"
                          >
                            {copiedId === item.id ? (
                              <Check className="h-3 w-3 text-emerald-700" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                        <p className="mt-0.5 font-bold text-zinc-700">
                          {item.nama_konsumen || "-"}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <Badge
                            variant={item.tipe === "DS" ? "info" : "neutral"}
                            className="text-[10px]"
                          >
                            {item.tipe}
                          </Badge>
                          <span className="font-mono text-[10px] font-bold text-zinc-500">
                            {formatJamColon(item.jam)}
                          </span>
                          {item.sla && (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700">
                              {item.sla}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Kolom 3: Toko & Cabang */}
                      <td className="px-3.5 py-3 align-top">
                        <p className="font-mono font-black text-[#00529B]">
                          {item.kode_toko || "-"}
                        </p>
                        <p className="font-bold text-zinc-900">
                          {item.nama_toko || "-"}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">
                          {item.cabang || "-"}
                        </p>
                      </td>

                      {/* Kolom 4: AC/AM & PIC */}
                      <td className="px-3.5 py-3 align-top">
                        <p className="text-[11px] font-bold text-zinc-900">
                          <span className="text-zinc-400">AC:</span>{" "}
                          {item.nama_ac || "-"}
                        </p>
                        <p className="text-[11px] font-semibold text-zinc-600">
                          <span className="text-zinc-400">AM:</span>{" "}
                          {item.nama_am || "-"}
                        </p>
                        <div className="mt-1">
                          <Badge variant="neutral" className="text-[10px]">
                            PIC: {item.pic || "Belum Dipetakan"}
                          </Badge>
                        </div>
                      </td>

                      {/* Kolom 5: Kategori & Kendala */}
                      <td className="max-w-[260px] px-3.5 py-3 align-top">
                        {item.grouping && (
                          <span className="mb-1 inline-block rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-800">
                            {item.grouping}
                          </span>
                        )}
                        <p
                          className="text-xs font-medium text-zinc-800"
                          title={item.kendala ?? ""}
                        >
                          {item.clean_kendala || (
                            <span className="italic text-zinc-400">
                              Tanpa catatan tambahan
                            </span>
                          )}
                        </p>
                        {/* Penanda Bukti Gambar Google Drive / Persetujuan Otorisasi */}
                        {item.proof &&
                          (item.proof.hasImage ||
                            item.proof.approvedWithoutImage) && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {item.proof.hasImage && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewProofItem(item)}
                                  className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#DBEAFE] px-2 py-0.5 text-[10px] font-black text-[#00529B] hover:bg-blue-200"
                                >
                                  <ImageIcon
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  <span>Lihat Bukti Foto</span>
                                </button>
                              )}
                              {item.proof.approvedWithoutImage && (
                                <span
                                  title={
                                    item.proof.approvedBy
                                      ? `Disetujui oleh ${item.proof.approvedBy}`
                                      : "Disetujui secara digital"
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-800"
                                >
                                  <ShieldCheck
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  <span>Disetujui AC/AM</span>
                                </span>
                              )}
                            </div>
                          )}
                      </td>

                      {/* Kolom 6: Update Terakhir */}
                      <td className="px-3.5 py-3 align-top">
                        <div className="space-y-1">
                          {updSrc.kind !== "NONE" ? (
                            <span
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-black ${
                                updSrc.kind === "AC" || updSrc.kind === "AM"
                                  ? "border-blue-800 bg-blue-100 text-blue-900"
                                  : updSrc.kind === "HO"
                                    ? "border-emerald-800 bg-emerald-100 text-emerald-900"
                                    : "border-zinc-400 bg-zinc-100 text-zinc-800"
                              }`}
                            >
                              {updSrc.badgeLabel}: {updSrc.actorName}
                            </span>
                          ) : (
                            <span className="text-zinc-400">-</span>
                          )}
                          <p className="font-mono text-[10px] font-bold text-zinc-500">
                            {item.tanggal} • {formatTimeWib(item.updated_at)} WIB
                          </p>
                        </div>
                      </td>

                      {/* Kolom 7: Aksi Proses PIC */}
                      <td className="px-3.5 py-3 text-right align-top">
                        <div className="flex flex-col items-end gap-1.5">
                          {!item.is_processed ? (
                            isReqBatal ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleProcess(item, "MARK_SUDAH_BATAL")
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-purple-700 px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition hover:bg-purple-800 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                )}
                                <span>Proses → Sudah Batal</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleProcess(item, "MARK_SUDAH_DIKIRIM")
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-emerald-700 px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition hover:bg-emerald-800 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Truck className="h-3.5 w-3.5" />
                                )}
                                <span>Selesai → Sudah Dikirim</span>
                              </button>
                            )
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-50 px-2 py-1 text-[11px] font-black text-emerald-800">
                                <Check className="h-3 w-3" />
                                Terproses
                              </span>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleProcess(item, "REOPEN")}
                                title="Buka ulang jika status perlu dikoreksi"
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2 text-[10px] font-bold text-zinc-600 hover:border-zinc-900 hover:text-zinc-900 disabled:opacity-50"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Batal Proses</span>
                              </button>
                            </div>
                          )}

                          <Link
                            href={`/monitoring/?q=${encodeURIComponent(item.shipment)}`}
                            prefetch={false}
                            className="text-[11px] font-extrabold text-[#00529B] hover:underline"
                          >
                            Buka di Monitoring →
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Pratinjau Bukti Foto Google Drive */}
      {previewProofItem?.proof && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Bukti foto ${previewProofItem.shipment}`}
          onClick={() => setPreviewProofItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[6px_6px_0px_#18181B]"
          >
            <div className="flex items-start justify-between gap-3 border-b-2 border-zinc-900 bg-[#FFFDF5] px-4 py-3">
              <div className="min-w-0">
                <p className="font-mono text-xs font-black text-[#00529B]">
                  {previewProofItem.kode_toko} • {previewProofItem.shipment}
                </p>
                <h2 className="truncate text-sm font-black text-zinc-900">
                  Bukti Pengajuan — {previewProofItem.nama_toko || "-"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProofItem(null)}
                aria-label="Tutup pratinjau bukti"
                className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-800 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {previewProofItem.proof.imageProxyUrl && (
                <div className="flex items-center justify-center rounded-xl border-2 border-zinc-900 bg-zinc-100 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewProofItem.proof.imageProxyUrl}
                    alt={`Bukti ${previewProofItem.shipment}`}
                    className="max-h-[52vh] w-auto rounded-lg object-contain"
                  />
                </div>
              )}

              <div className="rounded-xl border border-zinc-300 bg-zinc-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-black text-zinc-900">
                    <FolderTree className="h-4 w-4 text-[#00529B]" />
                    Lokasi Google Drive
                  </span>
                  {previewProofItem.proof.driveWebViewLink && (
                    <a
                      href={previewProofItem.proof.driveWebViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2.5 py-1 text-[11px] font-black text-zinc-900 hover:bg-[#F2C600]"
                    >
                      <span>Buka di Google Drive</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {previewProofItem.proof.drivePrimaryPath && (
                  <p className="mt-2 font-mono text-[11px] text-zinc-700">
                    <strong>File Asli:</strong>{" "}
                    {previewProofItem.proof.drivePrimaryPath}
                  </p>
                )}

                {previewProofItem.proof.driveShortcutPaths.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <p className="text-[11px] font-black text-zinc-700">
                      Pintasan Aktif (
                      {previewProofItem.proof.driveShortcutPaths.length}):
                    </p>
                    <ul className="space-y-0.5 font-mono text-[10px] text-zinc-600">
                      {previewProofItem.proof.driveShortcutPaths.map((sp) => (
                        <li key={sp} className="truncate" title={sp}>
                          • {sp}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
