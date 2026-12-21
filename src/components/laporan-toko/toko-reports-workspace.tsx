"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquareShare,
  PackageCheck,
  Phone,
  Radio,
  RefreshCw,
  Search,
  Store,
  Table2,
  UserCheck,
} from "lucide-react";
import {
  readTokoSentMap,
  TokoAcConfirmModal,
  type SentTokoConfirmRecord,
  type TokoAcGroupRecipient,
} from "@/components/laporan-toko/toko-ac-confirm-modal";
import { AlertBanner } from "@/components/ui/alert-banner";
import {
  buildTempadSupervisorUrl,
  formatReadableWaPhone,
} from "@/lib/wa/template-engine";
import { getEffectiveSlaDisplay, isDaySlaLabel } from "@/lib/day-sla";
import { formatJamColon, formatTanggalIndo, getTodayDateWIB } from "@/lib/utils";
import type {
  SessionUser,
  TokoPendingReportItem,
  TokoPendingReportSummary,
} from "@/types/database";

type KindFilter = "ALL" | "BATAL" | "POD";
type ViewMode = "GROUPED_AC" | "TABLE";

const EMPTY_SUMMARY: TokoPendingReportSummary = {
  batalCount: 0,
  podCount: 0,
  totalCount: 0,
  uniqueAcCount: 0,
  uniqueTokoCount: 0,
};

function getSlaBadgeClass(sla: string | null): string {
  const s = (sla ?? "").trim();
  if (isDaySlaLabel(s)) {
    return "border-red-900 bg-[#E31E24] text-white";
  }
  if (s.startsWith("7.") || s.startsWith("6.") || s.startsWith("5.")) {
    return "border-red-300 bg-red-100 text-red-900";
  }
  if (s.startsWith("4.") || s.startsWith("3.")) {
    return "border-amber-300 bg-amber-100 text-amber-900";
  }
  return "border-zinc-300 bg-zinc-100 text-zinc-800";
}

function getCurrentWibClock(): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date());
}

export function TokoReportsWorkspace({ user }: { user: SessionUser }) {
  const searchParams = useSearchParams();
  const urlKind = (searchParams.get("kind") ?? "").toUpperCase();
  const initialKind: KindFilter =
    urlKind === "BATAL" || urlKind === "POD" ? urlKind : "ALL";

  const [tanggal, setTanggal] = useState<string>(() => getTodayDateWIB());
  const [includeYesterday, setIncludeYesterday] = useState(true);
  const [kindFilter, setKindFilter] = useState<KindFilter>(initialKind);
  const [picFilter, setPicFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("GROUPED_AC");

  const [summary, setSummary] =
    useState<TokoPendingReportSummary>(EMPTY_SUMMARY);
  const [items, setItems] = useState<TokoPendingReportItem[]>([]);
  const [activePics, setActivePics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSyncLabel, setLastSyncLabel] = useState<string>("-");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waModalAcKey, setWaModalAcKey] = useState<string | null>(null);
  const [waModalTokoCode, setWaModalTokoCode] = useState<string | null>(null);
  const [sentMap, setSentMap] = useState<Record<string, SentTokoConfirmRecord>>(
    () => readTokoSentMap(getTodayDateWIB())
  );

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (urlKind === "BATAL" || urlKind === "POD") {
      setKindFilter(urlKind);
    }
  }, [urlKind]);

  useEffect(() => {
    setSentMap(readTokoSentMap(tanggal));
  }, [tanggal]);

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
          pic: picFilter,
        });
        if (searchQuery.trim()) params.set("q", searchQuery.trim());
        if (opts?.fresh) params.set("fresh", "1");

        const res = await fetch(
          `/api/toko-pending-reports?${params.toString()}`,
          { cache: "no-cache", signal: ctrl.signal }
        );
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(
            data?.error?.reason ||
              data?.error?.title ||
              "Gagal memuat laporan anak toko."
          );
        }
        setSummary(data.summary ?? EMPTY_SUMMARY);
        setItems(Array.isArray(data.items) ? data.items : []);
        if (Array.isArray(data.activePics)) setActivePics(data.activePics);
        setErrorMsg(null);
        setLastSyncLabel(getCurrentWibClock());
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Gagal memuat laporan anak toko."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tanggal, includeYesterday, kindFilter, picFilter, searchQuery]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchData({ silent: items.length > 0 });
    }, 100);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchData]);

  // Auto-sync via SSE ketika Anak Toko isi laporan baru atau AC/AM selesai validasi
  useEffect(() => {
    let timer: number | null = null;
    function onSseUpdate() {
      if (document.visibilityState !== "visible") return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        void fetchData({ silent: true, fresh: false });
      }, 350);
    }
    window.addEventListener("sapa:sse-update", onSseUpdate);
    return () => {
      window.removeEventListener("sapa:sse-update", onSseUpdate);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [fetchData]);

  // Kelompokkan laporan Anak Toko per AC -> lalu per Toko
  const acGroups = useMemo(() => {
    interface AccGroupInternal extends TokoAcGroupRecipient {
      pics: Set<string>;
      storesMap: Map<
        string,
        {
          tokoKey: string;
          kodeToko: string;
          namaToko: string;
          pelapor: string;
          noToko: string;
          items: TokoPendingReportItem[];
        }
      >;
    }

    const map = new Map<string, AccGroupInternal>();

    for (const item of items) {
      const acName = item.nama_ac?.trim() || "";
      const amName = item.nama_am?.trim() || "";
      const cabang = item.cabang?.trim() || "-";
      const acKey = `${cabang.toUpperCase()}|${(acName || amName || "TANPA_AC").toUpperCase()}`;

      let grp = map.get(acKey);
      if (!grp) {
        grp = {
          key: acKey,
          cabang,
          namaAc: acName,
          noAc: item.no_ac?.trim() || "",
          namaAm: amName,
          noAm: item.no_am?.trim() || "",
          items: [],
          pics: new Set(),
          storesMap: new Map(),
        };
        map.set(acKey, grp);
      }
      if (!grp.noAc && item.no_ac?.trim()) grp.noAc = item.no_ac.trim();
      if (!grp.noAm && item.no_am?.trim()) grp.noAm = item.no_am.trim();
      if (item.pic?.trim()) grp.pics.add(item.pic.trim());
      grp.items.push(item);

      const kode = item.kode_toko?.trim() || "-";
      const nama = item.nama_toko?.trim() || "Toko";
      const tokoKey = `${kode.toUpperCase()}|${nama.toUpperCase()}`;
      let storeBucket = grp.storesMap.get(tokoKey);
      if (!storeBucket) {
        storeBucket = {
          tokoKey,
          kodeToko: kode,
          namaToko: nama,
          pelapor: item.nama_pejabat?.trim() || "",
          noToko: item.no_toko?.trim() || "",
          items: [],
        };
        grp.storesMap.set(tokoKey, storeBucket);
      }
      if (!storeBucket.pelapor && item.nama_pejabat?.trim()) {
        storeBucket.pelapor = item.nama_pejabat.trim();
      }
      storeBucket.items.push(item);
    }

    const list = Array.from(map.values()).map((g) => ({
      ...g,
      picList: Array.from(g.pics),
      stores: Array.from(g.storesMap.values()).sort((a, b) =>
        a.kodeToko.localeCompare(b.kodeToko, "id-ID")
      ),
    }));

    // Urutkan AC dengan jumlah laporan terbanyak di paling atas
    list.sort(
      (a, b) =>
        b.items.length - a.items.length ||
        a.cabang.localeCompare(b.cabang, "id-ID") ||
        (a.namaAc || a.namaAm).localeCompare(b.namaAc || b.namaAm, "id-ID")
    );
    return list;
  }, [items]);

  function openWaModal(acKey: string, tokoCode?: string | null) {
    setWaModalAcKey(acKey);
    setWaModalTokoCode(tokoCode ?? null);
    setWaModalOpen(true);
  }

  function handleCopyShipment(item: TokoPendingReportItem) {
    void navigator.clipboard.writeText(item.shipment);
    setCopiedId(item.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === item.id ? null : cur));
    }, 1500);
  }

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-4 px-3 py-4 sm:px-5 lg:px-6">
      {/* Header Utama */}
      <section className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[4px_4px_0px_#18181B]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2.5 py-0.5 text-[11px] font-black uppercase text-zinc-900">
                <Store className="h-3.5 w-3.5" />
                Khusus Laporan Anak Toko
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-700 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <Radio className="h-3 w-3 animate-pulse text-emerald-600" />
                Live Sync • {lastSyncLabel}
              </span>
            </div>
            <h1 className="text-xl font-black tracking-tight text-zinc-900 sm:text-2xl">
              Laporan Anak Toko (Belum Validasi AC/AM)
            </h1>
            <p className="max-w-3xl text-xs font-medium leading-relaxed text-zinc-600">
              Mengumpulkan order yang dilaporkan <strong>Pembatalan Order</strong> atau{" "}
              <strong>Kendala POD</strong> oleh Anak Toko per <strong>AC / Toko</strong> agar PIC bisa kirim pesan konfirmasi ke AC meminta validasi Bukti / Otorisasi. Data ini{" "}
              <strong>tidak masuk Menunggu Proses PIC</strong> sebelum divalidasi oleh AC/AM.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/pengajuan/"
              prefetch={false}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] px-3 text-xs font-black text-zinc-900 hover:bg-[#FFD100]"
            >
              <span>Buka Pengajuan AC/AM</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => void fetchData({ silent: true, fresh: true })}
              disabled={refreshing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#00529B] px-3.5 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#003E78] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {/* Kartu KPI Ringkas */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setKindFilter("ALL")}
            className={`rounded-2xl border-2 border-zinc-900 p-3 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
              kindFilter === "ALL" ? "bg-[#FFD100]" : "bg-white"
            }`}
          >
            <span className="text-[11px] font-black uppercase text-zinc-700">
              Total Belum Validasi AC/AM
            </span>
            <p className="mt-1 text-2xl font-black tabular-nums text-zinc-900">
              {summary.totalCount.toLocaleString("id-ID")}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setKindFilter("BATAL")}
            className={`rounded-2xl border-2 border-zinc-900 p-3 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
              kindFilter === "BATAL" ? "bg-rose-100" : "bg-white"
            }`}
          >
            <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-rose-800">
              <Ban className="h-3.5 w-3.5" />
              Pembatalan Order Toko
            </span>
            <p className="mt-1 text-2xl font-black tabular-nums text-[#E31E24]">
              {summary.batalCount.toLocaleString("id-ID")}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setKindFilter("POD")}
            className={`rounded-2xl border-2 border-zinc-900 p-3 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
              kindFilter === "POD" ? "bg-amber-100" : "bg-white"
            }`}
          >
            <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-amber-800">
              <PackageCheck className="h-3.5 w-3.5" />
              Kendala POD Toko
            </span>
            <p className="mt-1 text-2xl font-black tabular-nums text-amber-900">
              {summary.podCount.toLocaleString("id-ID")}
            </p>
          </button>

          <div className="rounded-2xl border-2 border-zinc-900 bg-[#EFF6FF] p-3 shadow-[3px_3px_0px_#18181B]">
            <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-[#00529B]">
              <UserCheck className="h-3.5 w-3.5" />
              AC &amp; Toko Terkait
            </span>
            <p className="mt-1 text-xl font-black tabular-nums text-zinc-900">
              {summary.uniqueAcCount} AC{" "}
              <span className="text-xs font-bold text-zinc-600">
                ({summary.uniqueTokoCount} Toko)
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Toolbar Filter & Pencarian */}
      <section className="rounded-2xl border-2 border-zinc-900 bg-white p-3.5 shadow-[3px_3px_0px_#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-zinc-50 px-2.5 text-xs font-bold">
              <Calendar className="h-3.5 w-3.5 text-[#00529B]" />
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value || getTodayDateWIB())}
                className="bg-transparent text-xs font-black text-zinc-900 focus:outline-none"
              />
            </label>

            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-zinc-300 bg-white px-2.5 text-xs font-bold text-zinc-800 hover:border-zinc-900">
              <input
                type="checkbox"
                checked={includeYesterday}
                onChange={(e) => setIncludeYesterday(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-zinc-400 text-[#00529B]"
              />
              <span>+ Kemarin</span>
            </label>

            <select
              aria-label="Filter PIC"
              value={picFilter}
              onChange={(e) => setPicFilter(e.target.value)}
              className="h-9 rounded-xl border-2 border-zinc-300 bg-white px-2.5 text-xs font-bold text-zinc-800 focus:border-zinc-900 focus:outline-none"
            >
              <option value="ALL">Semua PIC</option>
              {activePics.map((p) => (
                <option key={p} value={p}>
                  PIC: {p}
                </option>
              ))}
            </select>

            <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari AC, toko, shipment, alasan..."
                className="h-9 w-full rounded-xl border-2 border-zinc-300 bg-white pl-8 pr-3 text-xs font-semibold text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border-2 border-zinc-900 bg-zinc-100 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("GROUPED_AC")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black transition ${
                  viewMode === "GROUPED_AC"
                    ? "bg-[#00529B] text-white"
                    : "text-zinc-700 hover:text-zinc-900"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Per AC / Toko ({acGroups.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("TABLE")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black transition ${
                  viewMode === "TABLE"
                    ? "bg-[#00529B] text-white"
                    : "text-zinc-700 hover:text-zinc-900"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>Tabel ({items.length})</span>
              </button>
            </div>

            {acGroups.length > 0 && (
              <button
                type="button"
                onClick={() => openWaModal(acGroups[0].key)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#107C41] px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#0B5A30]"
              >
                <MessageSquareShare className="h-3.5 w-3.5" />
                <span>WA Batch AC ({acGroups.length})</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {errorMsg && (
        <AlertBanner
          variant="error"
          title="Gagal Memuat Laporan Anak Toko"
          description={errorMsg}
        />
      )}

      {/* Konten Utama */}
      {loading && items.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-8">
          <Loader2 className="h-7 w-7 animate-spin text-[#00529B]" />
          <p className="text-xs font-bold text-zinc-600">
            Memuat laporan anak toko untuk {formatTanggalIndo(tanggal)}...
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-8 text-center shadow-[3px_3px_0px_#18181B]">
          <CheckCircle2 className="h-10 w-10 text-emerald-600" />
          <p className="text-base font-black text-zinc-900">
            Tidak ada laporan Pembatalan / POD Anak Toko yang menunggu validasi AC/AM
          </p>
          <p className="max-w-md text-xs font-medium text-zinc-600">
            Semua laporan pembatalan/POD Anak Toko pada filter saat ini sudah divalidasi AC/AM atau belum ada laporan baru.
          </p>
        </div>
      ) : viewMode === "GROUPED_AC" ? (
        <div className="space-y-4">
          {acGroups.map((grp) => {
            const sentInfo = sentMap[grp.key];
            const batalQty = grp.items.filter(
              (i) => i.report_kind === "BATAL"
            ).length;
            const podQty = grp.items.filter(
              (i) => i.report_kind === "POD"
            ).length;
            const acTempadUrl = buildTempadSupervisorUrl(
              grp.namaAc ? "AC" : "AM",
              grp.namaAc || grp.namaAm
            );

            return (
              <article
                key={grp.key}
                className="overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B]"
              >
                {/* Header AC Card */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-zinc-900 bg-[#FFF8D6] px-4 py-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-zinc-900 bg-zinc-900 px-2 py-0.5 text-[10.5px] font-black uppercase text-[#FFD100]">
                        {grp.cabang}
                      </span>
                      <h2 className="text-sm font-black text-zinc-900 sm:text-base">
                        AC: {grp.namaAc || "Tidak Tercantum"}
                      </h2>
                      {grp.namaAm && (
                        <span className="text-xs font-bold text-zinc-600">
                          • AM: {grp.namaAm}
                        </span>
                      )}
                      {sentInfo && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-700 bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-900">
                          <CheckCircle2 className="h-3 w-3" />
                          Sudah di-WA
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-zinc-700">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-[#107C41]" />
                        {grp.noAc ? (
                          <span className="font-mono font-bold text-zinc-900">
                            {formatReadableWaPhone(grp.noAc)}
                          </span>
                        ) : (
                          <span className="text-red-600">No. AC kosong</span>
                        )}
                      </span>
                      <span>• {grp.stores.length} Toko</span>
                      {batalQty > 0 && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-black text-rose-800">
                          {batalQty} Batal
                        </span>
                      )}
                      {podQty > 0 && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-black text-amber-800">
                          {podQty} POD
                        </span>
                      )}
                      {grp.picList.length > 0 && (
                        <span className="text-zinc-500">
                          PIC: {grp.picList.join(", ")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {acTempadUrl && (
                      <a
                        href={acTempadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-black text-[#00529B] hover:bg-blue-50"
                      >
                        <span>TemPad AC</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openWaModal(grp.key)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#107C41] px-3.5 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#0B5A30]"
                    >
                      <MessageSquareShare className="h-3.5 w-3.5" />
                      <span>Kirim WA ke AC ({grp.items.length} Order)</span>
                    </button>
                  </div>
                </div>

                {/* Daftar Toko di bawah AC */}
                <div className="divide-y-2 divide-zinc-200">
                  {grp.stores.map((st) => (
                    <div key={st.tokoKey} className="p-3.5 sm:px-4">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-900 bg-[#00529B] px-2 py-0.5 font-mono text-xs font-black text-white">
                            <Store className="h-3 w-3" />
                            {st.kodeToko}
                          </span>
                          <span className="text-sm font-black text-zinc-900">
                            {st.namaToko}
                          </span>
                          {st.pelapor && (
                            <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700">
                              Pelapor Toko: {st.pelapor}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => openWaModal(grp.key, st.kodeToko)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-50 px-2.5 text-[11px] font-black text-emerald-900 hover:bg-emerald-100"
                        >
                          <MessageSquareShare className="h-3 w-3" />
                          <span>WA AC Khusus Toko Ini ({st.items.length})</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {st.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-300 bg-zinc-50/75 px-3 py-2 text-xs"
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-black uppercase ${
                                  item.report_kind === "BATAL"
                                    ? "border-rose-300 bg-rose-100 text-rose-900"
                                    : "border-amber-300 bg-amber-100 text-amber-900"
                                }`}
                              >
                                {item.report_kind === "BATAL"
                                  ? "Pembatalan Order"
                                  : "Kendala POD"}
                              </span>

                              <button
                                type="button"
                                onClick={() => handleCopyShipment(item)}
                                title="Salin nomor shipment"
                                className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 py-0.5 font-mono font-black text-zinc-900 hover:border-zinc-900"
                              >
                                <span>{item.shipment}</span>
                                {copiedId === item.id ? (
                                  <Check className="h-3 w-3 text-[#107C41]" />
                                ) : (
                                  <Copy className="h-3 w-3 text-zinc-400" />
                                )}
                              </button>

                              <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-black text-zinc-800">
                                {item.tipe}
                              </span>

                              {(() => {
                                const eff = getEffectiveSlaDisplay(item);
                                if (!eff.isDaySla && !item.sla) return null;
                                return (
                                  <span
                                    title={eff.tooltip || undefined}
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${getSlaBadgeClass(eff.label)}`}
                                  >
                                    {eff.label}
                                  </span>
                                );
                              })()}

                              {item.is_yesterday && (
                                <span className="rounded border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-950">
                                  Kemarin ({item.tanggal})
                                </span>
                              )}

                              <span className="font-mono text-[11px] font-bold text-zinc-600">
                                Jam {formatJamColon(item.jam)}
                              </span>

                              {item.nama_konsumen && (
                                <span className="font-bold text-zinc-800">
                                  • {item.nama_konsumen}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full border border-[#00529B]/30 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#00529B]">
                                {item.toko_sub_category ||
                                  item.grouping ||
                                  "Belum ada sub-alasan"}
                              </span>
                              {item.clean_kendala && (
                                <span className="max-w-xs truncate text-[11px] font-medium text-zinc-600" title={item.clean_kendala}>
                                  “{item.clean_kendala}”
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Mode Tabel Detail Semua Pesanan */
        <div className="overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-zinc-900 bg-[#FFF8D6] text-[11px] font-black uppercase text-zinc-900">
                  <th className="px-3 py-2.5">Jenis</th>
                  <th className="px-3 py-2.5">No. Shipment</th>
                  <th className="px-3 py-2.5">Toko</th>
                  <th className="px-3 py-2.5">AC / Cabang</th>
                  <th className="px-3 py-2.5">Alasan Anak Toko</th>
                  <th className="px-3 py-2.5">Catatan &amp; Pelapor</th>
                  <th className="px-3 py-2.5">SLA / Jam</th>
                  <th className="px-3 py-2.5 text-right">Aksi WA AC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {items.map((item) => {
                  const acKey = `${(item.cabang?.trim() || "-").toUpperCase()}|${(
                    item.nama_ac?.trim() ||
                    item.nama_am?.trim() ||
                    "TANPA_AC"
                  ).toUpperCase()}`;
                  return (
                    <tr key={item.id} className="hover:bg-blue-50/40">
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-black uppercase ${
                            item.report_kind === "BATAL"
                              ? "border-rose-300 bg-rose-100 text-rose-900"
                              : "border-amber-300 bg-amber-100 text-amber-900"
                          }`}
                        >
                          {item.report_kind === "BATAL" ? "BATAL" : "POD"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleCopyShipment(item)}
                          className="inline-flex items-center gap-1 font-mono font-black text-zinc-900 hover:text-[#00529B]"
                        >
                          <span>{item.shipment}</span>
                          {copiedId === item.id ? (
                            <Check className="h-3 w-3 text-[#107C41]" />
                          ) : (
                            <Copy className="h-3 w-3 text-zinc-400" />
                          )}
                        </button>
                        <div className="text-[10.5px] font-medium text-zinc-500">
                          {item.nama_konsumen || "-"} ({item.tipe})
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-black text-zinc-900">
                          {item.kode_toko} {item.nama_toko}
                        </p>
                        {item.is_yesterday && (
                          <span className="text-[10px] font-bold text-amber-700">
                            Kemarin ({item.tanggal})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-zinc-900">
                          {item.nama_ac || "-"}
                        </p>
                        <p className="text-[10.5px] font-semibold text-zinc-500">
                          {item.cabang || "-"}
                          {item.no_ac
                            ? ` • ${formatReadableWaPhone(item.no_ac)}`
                            : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-block rounded-full border border-[#00529B]/30 bg-blue-50 px-2 py-0.5 text-[11px] font-extrabold text-[#00529B]">
                          {item.toko_sub_category || item.grouping || "-"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="max-w-xs font-medium text-zinc-800">
                          {item.clean_kendala || "-"}
                        </p>
                        {item.nama_pejabat && (
                          <p className="text-[10px] font-bold text-zinc-500">
                            Pelapor: {item.nama_pejabat}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {(() => {
                          const eff = getEffectiveSlaDisplay(item);
                          if (!eff.isDaySla && !item.sla) return null;
                          return (
                            <span
                              title={eff.tooltip || undefined}
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-black ${getSlaBadgeClass(eff.label)}`}
                            >
                              {eff.label}
                            </span>
                          );
                        })()}
                        <div className="mt-0.5 font-mono text-[10.5px] font-bold text-zinc-600">
                          {formatJamColon(item.jam)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => openWaModal(acKey, item.kode_toko)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#107C41] px-2.5 text-[11px] font-black text-white hover:bg-[#0B5A30]"
                        >
                          <MessageSquareShare className="h-3 w-3" />
                          <span>WA AC</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi WA ke AC */}
      <TokoAcConfirmModal
        open={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        groups={acGroups}
        initialGroupKey={waModalAcKey}
        initialFilterTokoCode={waModalTokoCode}
        tanggal={tanggal}
        picName={user.nama}
        onContactUpdated={() => void fetchData({ silent: true, fresh: false })}
        onSentUpdated={setSentMap}
      />
    </main>
  );
}
