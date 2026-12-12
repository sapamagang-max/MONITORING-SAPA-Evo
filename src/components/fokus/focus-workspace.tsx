"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Inbox,
  Loader2,
  MessageCircle,
  RefreshCw,
  Store,
  Users,
  X,
} from "lucide-react";
import {
  buildProofDownloadFilename,
  ProofPhotoCell,
  startProofImageDrag,
} from "@/components/pengajuan/proof-photo-cell";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import {
  parseKendalaTag,
  parseTicketUpdateSource,
} from "@/lib/ticket-source";
import { formatJamRange, formatTanggalIndo, getTodayDateWIB } from "@/lib/utils";
import type {
  GroupedDropdownOptions,
  MonitoringTicket,
  SessionUser,
  TempadSubmissionLog,
  TicketProofMeta,
  WorkflowNode,
} from "@/types/database";

interface FocusTicketRow extends MonitoringTicket {
  is_yesterday?: boolean;
  source_kind?: string;
  proof?: TicketProofMeta | null;
}

interface FocusContacts {
  kode_toko: string | null;
  nama_toko: string | null;
  no_toko: string | null;
  cabang: string | null;
  nama_ac: string | null;
  no_ac: string | null;
  nama_am: string | null;
  no_am: string | null;
  pic: string | null;
}

interface FocusSummary {
  totalToday: number;
  selesaiToday: number;
  pendingToday: number;
  totalAllRows: number;
  reqBatalCount: number;
  tidakPodCount: number;
}

interface FocusWorkspaceProps {
  user: SessionUser;
}

function formatWibTime(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

function statusPillClasses(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "sudah batal" || s === "pembatalan selesai") {
    return "border-purple-900 bg-purple-700 text-white";
  }
  if (s === "pembatalan ditolak" || s === "pod ditolak") {
    return "border-red-900 bg-[#E31E24] text-white";
  }
  if (
    s === "sudah dikirim" ||
    s === "titik sudah disesuaikan" ||
    s === "status pesanan sudah selesai" ||
    s === "selesai" ||
    s === "done"
  ) {
    return "border-emerald-900 bg-emerald-700 text-white";
  }
  if (s === "belum") {
    return "border-red-300 bg-red-100 text-red-900";
  }
  return "border-blue-300 bg-blue-100 text-blue-900";
}

function inferTriggerKey(t: FocusTicketRow): string {
  const upper = (t.kendala ?? "").trim().toUpperCase();
  const sl = t.status.trim().toLowerCase();
  if (
    upper.startsWith("[REQ BATAL]") ||
    sl === "req batal" ||
    sl === "sudah batal" ||
    sl === "pembatalan selesai" ||
    sl === "pembatalan ditolak"
  ) {
    return "REQ_BATAL";
  }
  if (
    upper.startsWith("[BARANG SUDAH DITERIMA TIDAK BISA POD]") ||
    sl === "sudah dikirim" ||
    sl === "titik sudah disesuaikan" ||
    sl === "pod ditolak"
  ) {
    return "TIDAK_BISA_POD";
  }
  if (upper.startsWith("[AKAN DIKIRIM]")) return "AKAN_DIKIRIM";
  if (upper.startsWith("[SELESAI KIRIM]")) return "SELESAI_KIRIM";
  if (upper.startsWith("[BARANG DARI DC BELUM DIKIRIM]")) return "DC_BELUM";
  return "LAINNYA";
}

export function FocusWorkspace({ user }: FocusWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const mode: "TOKO" | "AC" =
    (searchParams.get("mode") ?? "TOKO").toUpperCase() === "AC"
      ? "AC"
      : "TOKO";
  const kodeToko = (searchParams.get("kodeToko") ?? "").trim().toUpperCase();
  const namaAc = (searchParams.get("namaAc") ?? "").trim();
  const cabang = (searchParams.get("cabang") ?? "").trim();
  const tanggal = (searchParams.get("tanggal") ?? "").trim() || getTodayDateWIB();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [contacts, setContacts] = useState<FocusContacts | null>(null);
  const [summary, setSummary] = useState<FocusSummary>({
    totalToday: 0,
    selesaiToday: 0,
    pendingToday: 0,
    totalAllRows: 0,
    reqBatalCount: 0,
    tidakPodCount: 0,
  });
  const [tickets, setTickets] = useState<FocusTicketRow[]>([]);
  const [logs, setLogs] = useState<TempadSubmissionLog[]>([]);
  const [dropdowns, setDropdowns] = useState<GroupedDropdownOptions>({});
  const [workflowNodes, setWorkflowNodes] = useState<WorkflowNode[]>([]);

  const [savingIds, setSavingIds] = useState<Record<number, boolean>>({});
  const [savedIds, setSavedIds] = useState<Record<number, boolean>>({});
  const [kendalaDrafts, setKendalaDrafts] = useState<Record<number, string>>(
    {}
  );
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [previewProofTicket, setPreviewProofTicket] =
    useState<FocusTicketRow | null>(null);

  const kendalaTimersRef = useRef<Record<number, number>>({});
  const savedTimersRef = useRef<Record<number, number>>({});

  useEffect(() => {
    const kMap = kendalaTimersRef.current;
    const sMap = savedTimersRef.current;
    return () => {
      Object.values(kMap).forEach((t) => window.clearTimeout(t));
      Object.values(sMap).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const fetchFocus = useCallback(
    async (opts?: { silent?: boolean; fresh?: boolean }) => {
      if (!kodeToko && !namaAc) {
        setLoading(false);
        return;
      }
      if (opts?.silent) setRefreshing(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams({ mode, tanggal });
        if (kodeToko) params.set("kodeToko", kodeToko);
        if (namaAc) params.set("namaAc", namaAc);
        if (cabang) params.set("cabang", cabang);
        if (opts?.fresh) params.set("fresh", "1");

        const res = await fetch(`/api/monitoring/focus?${params.toString()}`, {
          cache: "no-cache",
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(
            data?.error?.reason ||
              data?.error?.title ||
              "Gagal memuat data khusus Toko / AC."
          );
        }
        setContacts(data.contacts ?? null);
        setSummary(
          data.summary ?? {
            totalToday: 0,
            selesaiToday: 0,
            pendingToday: 0,
            totalAllRows: 0,
            reqBatalCount: 0,
            tidakPodCount: 0,
          }
        );
        setTickets(Array.isArray(data.tickets) ? data.tickets : []);
        setLogs(Array.isArray(data.submissionLogs) ? data.submissionLogs : []);
        if (data.dropdowns) setDropdowns(data.dropdowns);
        if (Array.isArray(data.workflowNodes)) {
          setWorkflowNodes(data.workflowNodes);
        }
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Gagal memuat data khusus Toko / AC."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [mode, kodeToko, namaAc, cabang, tanggal]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchFocus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchFocus]);

  useEffect(() => {
    let debounceTimer: number | null = null;
    function onSse() {
      if (document.visibilityState !== "visible") return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (document.visibilityState === "visible") {
          void fetchFocus({ silent: true, fresh: false });
        }
      }, 350);
    }
    window.addEventListener("sapa:sse-update", onSse);
    return () => {
      window.removeEventListener("sapa:sse-update", onSse);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
    };
  }, [fetchFocus]);

  async function saveRowPatch(
    t: FocusTicketRow,
    patch: {
      status?: string;
      grouping?: string | null;
      kendala?: string | null;
      nodeId?: string;
    }
  ) {
    setSavingIds((prev) => ({ ...prev, [t.id]: true }));
    try {
      if (patch.nodeId) {
        const res = await fetch(`/api/special-requests/${t.id}/process`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nodeId: patch.nodeId }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data?.error?.reason || "Gagal memproses aksi PIC.");
        }
      } else {
        const nextStatus = patch.status ?? t.status;
        const nextGrouping =
          patch.grouping !== undefined ? patch.grouping : t.grouping;
        const nextKendala =
          patch.kendala !== undefined ? patch.kendala : t.kendala;

        const res = await fetch(`/api/tickets/${t.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: nextStatus,
            kondisi_motor: t.kondisi_motor ?? null,
            jumlah_personil: t.jumlah_personil ?? null,
            nama_pejabat: t.nama_pejabat ?? null,
            kendala: nextKendala,
            grouping: nextGrouping,
            status_konfirmasi_toko: t.status_konfirmasi_toko ?? null,
            input_pusat_bantuan: t.input_pusat_bantuan ?? null,
            kategori_pusat_bantuan: t.kategori_pusat_bantuan ?? null,
            input_admin_tools: t.input_admin_tools ?? null,
            gli: Boolean(t.gli),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data?.error?.reason || "Gagal menyimpan perubahan.");
        }
      }

      setSavedIds((prev) => ({ ...prev, [t.id]: true }));
      if (savedTimersRef.current[t.id]) {
        window.clearTimeout(savedTimersRef.current[t.id]);
      }
      savedTimersRef.current[t.id] = window.setTimeout(() => {
        setSavedIds((prev) => {
          if (!prev[t.id]) return prev;
          const next = { ...prev };
          delete next[t.id];
          return next;
        });
      }, 2200);

      await fetchFocus({ silent: true, fresh: false });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan pembaruan."
      );
    } finally {
      setSavingIds((prev) => ({ ...prev, [t.id]: false }));
    }
  }

  function handleKendalaInput(t: FocusTicketRow, val: string) {
    setKendalaDrafts((prev) => ({ ...prev, [t.id]: val }));
    if (kendalaTimersRef.current[t.id]) {
      window.clearTimeout(kendalaTimersRef.current[t.id]);
    }
    kendalaTimersRef.current[t.id] = window.setTimeout(() => {
      delete kendalaTimersRef.current[t.id];
      void saveRowPatch(t, { kendala: val || null });
    }, 650);
  }

  function switchMode(nextMode: "TOKO" | "AC") {
    const params = new URLSearchParams(searchParams.toString());
    params.set("mode", nextMode);
    router.replace(`/fokus/?${params.toString()}`);
  }

  const statusChoices = useMemo(
    () =>
      Array.from(
        new Set([
          ...(dropdowns.status ?? [
            "Belum",
            "Proses",
            "Menunggu Konfirmasi Toko",
            "Eskalasi Pusat Bantuan",
            "Selesai",
          ]),
          "Sudah Batal",
          "Pembatalan Selesai",
          "Pembatalan Ditolak",
          "Sudah Dikirim",
          "Titik Sudah Disesuaikan",
          "POD Ditolak",
          "Status Pesanan Sudah Selesai",
        ])
      ),
    [dropdowns.status]
  );

  const groupingChoices = useMemo(
    () => dropdowns.grouping ?? [],
    [dropdowns.grouping]
  );

  const waHref = (phone: string | null | undefined) => {
    if (!phone) return null;
    const digits = phone.replace(/\D/g, "");
    if (!digits) return null;
    const intl = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
    return `https://wa.me/${intl}`;
  };

  if (!kodeToko && !namaAc) {
    return (
      <main className="w-full px-3 py-4 sm:px-5 lg:px-6">
        <AlertBanner
          variant="warning"
          title="Belum Ada Toko atau AC yang Dipilih"
          description="Halaman khusus ini dibuka dari notifikasi pembaruan Toko / AC atau tombol Fokus Data."
          actionHint="Kembali ke Monitoring atau tunggu notifikasi input TemPad masuk."
        />
        <Link
          href="/monitoring/"
          prefetch={false}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-4 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Monitoring Spreadsheet</span>
        </Link>
      </main>
    );
  }

  return (
    <main className="w-full space-y-4 px-3 py-4 sm:px-5 lg:px-6">
      {/* Header Identitas Toko / AC */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[4px_4px_0px_#18181B]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/monitoring/"
              prefetch={false}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-zinc-100 px-2.5 text-xs font-black text-zinc-900 hover:bg-[#FFF8D6]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Monitoring</span>
            </Link>

            <span className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#00529B] px-2.5 py-0.5 text-xs font-black uppercase text-white">
              {mode === "AC" ? (
                <Users className="h-3.5 w-3.5" />
              ) : (
                <Store className="h-3.5 w-3.5" />
              )}
              <span>
                Menu Khusus {mode === "AC" ? `AC: ${contacts?.nama_ac || namaAc}` : `Toko: ${contacts?.kode_toko || kodeToko}`}
              </span>
            </span>

            <Badge variant="neutral">{formatTanggalIndo(tanggal)}</Badge>
          </div>

          <h1 className="text-xl font-black text-zinc-900">
            {mode === "AC"
              ? `${contacts?.nama_ac || namaAc} (${contacts?.cabang || cabang || "-"})`
              : `[${contacts?.kode_toko || kodeToko}] ${contacts?.nama_toko || "-"}`}
          </h1>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-zinc-600">
            <span>
              Cabang: <strong className="text-zinc-900">{contacts?.cabang || "-"}</strong>
            </span>
            <span>
              AC: <strong className="text-zinc-900">{contacts?.nama_ac || "-"}</strong>
            </span>
            <span>
              AM: <strong className="text-zinc-900">{contacts?.nama_am || "-"}</strong>
            </span>
            <span>
              PIC HO:{" "}
              <strong className="text-[#00529B]">
                {contacts?.pic || user.nama}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {kodeToko && (contacts?.nama_ac || namaAc) && (
            <div className="inline-flex overflow-hidden rounded-xl border-2 border-zinc-900 bg-zinc-100 text-xs font-black">
              <button
                type="button"
                onClick={() => switchMode("TOKO")}
                className={`h-8 px-3 transition ${
                  mode === "TOKO" ? "bg-[#107C41] text-white" : "text-zinc-700"
                }`}
              >
                Toko {kodeToko}
              </button>
              <button
                type="button"
                onClick={() => switchMode("AC")}
                className={`h-8 border-l border-zinc-900 px-3 transition ${
                  mode === "AC" ? "bg-[#00529B] text-white" : "text-zinc-700"
                }`}
              >
                Semua Toko AC
              </button>
            </div>
          )}

          {waHref(contacts?.no_toko) && (
            <a
              href={waHref(contacts?.no_toko)!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-zinc-900 bg-emerald-600 px-3 text-xs font-black text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WA Toko</span>
            </a>
          )}

          {waHref(contacts?.no_ac) && (
            <a
              href={waHref(contacts?.no_ac)!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-zinc-900 bg-[#107C41] px-3 text-xs font-black text-white hover:bg-emerald-800"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WA AC</span>
            </a>
          )}

          <Link
            href={`/pengajuan/?q=${encodeURIComponent(
              mode === "AC" ? contacts?.nama_ac || namaAc : kodeToko
            )}`}
            prefetch={false}
            className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3 text-xs font-black text-zinc-900 hover:bg-amber-300"
          >
            <Inbox className="h-3.5 w-3.5" />
            <span>Buka Pengajuan AC/AM</span>
          </Link>

          <button
            type="button"
            onClick={() => void fetchFocus({ silent: true, fresh: true })}
            disabled={refreshing}
            className="inline-flex h-8 items-center gap-1 rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-xs font-black text-zinc-900 hover:bg-zinc-100"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#00529B] ${
                refreshing ? "animate-spin" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border-2 border-zinc-900 bg-white p-3 shadow-[2px_2px_0px_#18181B]">
          <p className="text-[11px] font-black uppercase text-zinc-500">
            Total Hari Ini
          </p>
          <p className="mt-1 text-2xl font-black text-zinc-900">
            {summary.totalToday}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-zinc-900 bg-emerald-50 p-3 shadow-[2px_2px_0px_#18181B]">
          <p className="text-[11px] font-black uppercase text-emerald-800">
            Selesai
          </p>
          <p className="mt-1 text-2xl font-black text-emerald-900">
            {summary.selesaiToday}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-zinc-900 bg-red-50 p-3 shadow-[2px_2px_0px_#18181B]">
          <p className="text-[11px] font-black uppercase text-[#B91C1C]">
            Belum Selesai
          </p>
          <p className="mt-1 text-2xl font-black text-[#E31E24]">
            {summary.pendingToday}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-zinc-900 bg-[#FFF8D6] p-3 shadow-[2px_2px_0px_#18181B]">
          <p className="text-[11px] font-black uppercase text-amber-900">
            REQ BATAL / POD
          </p>
          <p className="mt-1 text-2xl font-black text-zinc-900">
            {summary.reqBatalCount + summary.tidakPodCount}
          </p>
        </div>
      </div>

      {errorMsg && (
        <AlertBanner
          variant="error"
          title="Gagal Memuat Data"
          description={errorMsg}
        />
      )}

      {/* Tabel Data Fokus Auto-Save */}
      <div className="overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-zinc-100 px-3.5 py-2">
          <span className="text-xs font-black text-zinc-900">
            Daftar Shipment ({tickets.length} baris • Hari Ini + Kemarin)
          </span>
          <span className="text-[11px] font-bold text-zinc-600">
            Auto-Save Aktif: setiap perubahan langsung tersimpan ke Monitoring
          </span>
        </div>

        {loading && tickets.length === 0 ? (
          <div className="flex items-center justify-center gap-2 p-12">
            <Loader2 className="h-5 w-5 animate-spin text-[#00529B]" />
            <span className="text-xs font-bold text-zinc-600">
              Memuat data fokus...
            </span>
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-10 text-center text-xs font-bold text-zinc-500">
            Tidak ada data shipment aktif untuk toko/AC ini pada tanggal yang dipilih.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-zinc-900 bg-zinc-900 text-[11px] font-black uppercase text-white">
                  <th className="px-3 py-2.5">Tanggal / Jam</th>
                  <th className="px-3 py-2.5">No. Shipment &amp; Konsumen</th>
                  <th className="px-3 py-2.5">Toko</th>
                  <th className="px-3 py-2.5">SLA &amp; Status Pusat</th>
                  <th className="px-3 py-2.5">Bukti Foto</th>
                  <th className="px-3 py-2.5 text-[#FFD100]">Aksi Proses PIC</th>
                  <th className="px-3 py-2.5 text-[#FFD100]">Status Monitoring</th>
                  <th className="px-3 py-2.5 text-[#FFD100]">Grouping / Alasan</th>
                  <th className="px-3 py-2.5 text-[#FFD100]">Kendala / Catatan</th>
                  <th className="px-3 py-2.5">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {tickets.map((t) => {
                  const trigKey = inferTriggerKey(t);
                  const nodeChoices = workflowNodes.filter(
                    (n) =>
                      n.isActive &&
                      (n.triggerKey === trigKey || n.triggerKey === "LAINNYA")
                  );
                  const exactNodes = workflowNodes.filter(
                    (n) => n.isActive && n.triggerKey === trigKey
                  );
                  const activeNodes = exactNodes.length > 0 ? exactNodes : nodeChoices;
                  const updSrc = parseTicketUpdateSource(t.updated_by);
                  const kTag = parseKendalaTag(t.kendala);
                  const isBusy = Boolean(savingIds[t.id]);
                  const isSaved = Boolean(savedIds[t.id]);
                  const kVal = kendalaDrafts[t.id] ?? t.kendala ?? "";

                  return (
                    <tr
                      key={`${t.tanggal}-${t.id}`}
                      className={
                        t.is_yesterday ? "bg-amber-50/40" : "bg-white hover:bg-blue-50/30"
                      }
                    >
                      <td className="px-3 py-2 align-top">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-mono font-bold text-zinc-800">
                            {t.tanggal}
                          </span>
                          {t.is_yesterday && (
                            <span className="rounded border border-amber-500 bg-amber-100 px-1 text-[9px] font-black text-amber-950">
                              Kemarin
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] font-bold text-zinc-500">
                          {formatJamRange(t.first_jam, t.last_jam, t.jam)}
                        </p>
                      </td>

                      <td className="px-3 py-2 align-top">
                        <div className="flex items-center gap-1">
                          <span className="font-mono font-black text-zinc-900">
                            {t.shipment}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(t.shipment).catch(() => {});
                              setCopiedId(t.id);
                              window.setTimeout(() => setCopiedId(null), 1200);
                            }}
                            className="rounded border border-zinc-200 p-0.5 text-zinc-500 hover:border-zinc-900"
                          >
                            {copiedId === t.id ? (
                              <Check className="h-3 w-3 text-emerald-700" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                        <p className="text-[11px] font-bold text-zinc-700">
                          {t.nama_konsumen || "-"}
                        </p>
                      </td>

                      <td className="px-3 py-2 align-top">
                        <span className="font-mono font-black text-[#00529B]">
                          {t.kode_toko || "-"}
                        </span>
                        <p className="text-[11px] font-semibold text-zinc-700">
                          {t.nama_toko || "-"}
                        </p>
                      </td>

                      <td className="px-3 py-2 align-top">
                        <Badge variant="warning" className="text-[10px]">
                          {t.sla || "-"}
                        </Badge>
                        <p className="mt-1 text-[10.5px] font-semibold text-zinc-600">
                          {t.status_order_pusat || "-"}
                        </p>
                      </td>

                      <td className="px-3 py-2 align-top">
                        <ProofPhotoCell
                          shipment={t.shipment}
                          kodeToko={t.kode_toko}
                          proof={t.proof}
                          onOpenPreview={() => setPreviewProofTicket(t)}
                        />
                      </td>

                      <td className="px-2 py-2 align-top">
                        <select
                          value=""
                          disabled={isBusy}
                          onChange={(e) => {
                            if (!e.target.value) return;
                            void saveRowPatch(t, { nodeId: e.target.value });
                          }}
                          className="h-8 w-44 rounded-lg border-2 border-zinc-900 bg-[#FFF8D6] px-2 text-[11px] font-black text-zinc-900"
                        >
                          <option value="">— Aksi Proses PIC —</option>
                          {activeNodes.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.actionLabel} → {n.nextStatus}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-2 py-2 align-top">
                        <select
                          value={t.status}
                          disabled={isBusy}
                          onChange={(e) =>
                            void saveRowPatch(t, { status: e.target.value })
                          }
                          className={`h-8 w-40 rounded-full border-2 px-2.5 text-[11px] font-black focus:outline-none ${statusPillClasses(
                            t.status
                          )}`}
                        >
                          {!statusChoices.includes(t.status) && (
                            <option value={t.status}>{t.status}</option>
                          )}
                          {statusChoices.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white font-semibold text-zinc-900"
                            >
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-2 py-2 align-top">
                        <select
                          value={t.grouping ?? ""}
                          disabled={isBusy}
                          onChange={(e) =>
                            void saveRowPatch(t, {
                              grouping: e.target.value || null,
                            })
                          }
                          className="h-8 w-44 rounded-lg border border-zinc-300 bg-white px-2 text-[11px] font-bold text-zinc-900"
                        >
                          <option value="">— Pilih Grouping —</option>
                          {t.grouping && !groupingChoices.includes(t.grouping) && (
                            <option value={t.grouping}>{t.grouping}</option>
                          )}
                          {groupingChoices.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-2 py-2 align-top">
                        <div className="flex items-center gap-1">
                          {kTag.tag && (
                            <span className="shrink-0 rounded bg-zinc-900 px-1 py-0.5 text-[9px] font-black text-[#FFD100]">
                              {kTag.tag}
                            </span>
                          )}
                          <input
                            type="text"
                            value={kVal}
                            onChange={(e) => handleKendalaInput(t, e.target.value)}
                            className="h-8 w-44 rounded-lg border border-zinc-300 bg-white px-2 text-[11px] font-medium text-zinc-900"
                          />
                        </div>
                      </td>

                      <td className="px-3 py-2 align-top">
                        <div className="flex flex-col gap-1">
                          {isBusy ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#00529B]">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Simpan...
                            </span>
                          ) : isSaved ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-700">
                              <Check className="h-3 w-3" />
                              Oke
                            </span>
                          ) : null}
                          <span className="text-[10px] font-bold text-zinc-700">
                            {updSrc.kind !== "NONE"
                              ? `${updSrc.badgeLabel}: ${updSrc.actorName}`
                              : "-"}
                          </span>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {formatWibTime(t.updated_at)}
                          </span>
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

      {/* Riwayat Input TemPad dari Toko / AC */}
      <div className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[3px_3px_0px_#18181B]">
        <h2 className="flex items-center gap-2 text-xs font-black uppercase text-zinc-900">
          <Clock className="h-4 w-4 text-[#00529B]" />
          <span>Riwayat Input TemPad-SAPA Terbaru ({logs.length})</span>
        </h2>
        {logs.length === 0 ? (
          <p className="mt-2 text-xs font-semibold text-zinc-500">
            Belum ada log input TemPad yang tercatat untuk periode ini.
          </p>
        ) : (
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {logs.map((l) => (
              <div
                key={l.id}
                className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-[#00529B]">
                    {l.actor_role}: {l.actor_name || "-"}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {formatWibTime(l.created_at)}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] font-bold text-zinc-900">
                  {l.shipment} • {l.kode_toko || "-"}
                </p>
                {l.submitted_grouping && (
                  <p className="mt-0.5 font-bold text-emerald-800">
                    Grouping: {l.submitted_grouping}
                  </p>
                )}
                {l.submitted_kendala && (
                  <p className="mt-0.5 text-[11px] text-zinc-600">
                    {l.submitted_kendala}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Pratinjau Foto Bukti */}
      {previewProofTicket?.proof && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewProofTicket(null)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[6px_6px_0px_#18181B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-zinc-900 bg-zinc-900 px-4 py-3 text-white">
              <p className="font-mono text-sm font-black">
                {previewProofTicket.shipment} — {previewProofTicket.kode_toko}
              </p>
              <button
                type="button"
                onClick={() => setPreviewProofTicket(null)}
                className="rounded bg-zinc-800 p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              {previewProofTicket.proof.imageProxyUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewProofTicket.proof.imageProxyUrl}
                  alt={`Bukti ${previewProofTicket.shipment}`}
                  draggable
                  onDragStart={(e) =>
                    startProofImageDrag(
                      e,
                      previewProofTicket.proof!.imageProxyUrl!,
                      buildProofDownloadFilename(
                        previewProofTicket.shipment,
                        previewProofTicket.kode_toko,
                        previewProofTicket.proof!.driveFileName
                      )
                    )
                  }
                  className="mx-auto max-h-[60vh] cursor-grab rounded-xl border border-zinc-300 object-contain"
                />
              )}
              <div className="flex justify-end gap-2">
                {previewProofTicket.proof.imageProxyUrl && (
                  <a
                    href={`${previewProofTicket.proof.imageProxyUrl}?download=1&filename=${encodeURIComponent(
                      buildProofDownloadFilename(
                        previewProofTicket.shipment,
                        previewProofTicket.kode_toko,
                        previewProofTicket.proof.driveFileName
                      )
                    )}`}
                    download={buildProofDownloadFilename(
                      previewProofTicket.shipment,
                      previewProofTicket.kode_toko,
                      previewProofTicket.proof.driveFileName
                    )}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-emerald-600 px-3 text-xs font-black text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh Foto</span>
                  </a>
                )}
                {previewProofTicket.proof.driveWebViewLink && (
                  <a
                    href={previewProofTicket.proof.driveWebViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#00529B] px-3 text-xs font-black text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Drive</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
