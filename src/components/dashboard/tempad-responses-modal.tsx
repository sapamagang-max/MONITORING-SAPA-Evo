"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Inbox,
  Loader2,
  PackageCheck,
  RefreshCw,
  Search,
  Store,
  Truck,
  Users,
  X,
} from "lucide-react";
import type { DashboardFilters } from "@/components/dashboard/filter-bar";
import type { MonitoringTicket } from "@/types/database";

export interface TempadResponseItem {
  actorRole: "TOKO" | "AC" | "AM" | string;
  actorName: string;
  actorPosition?: string | null;
  tempadChoice: string;
  tempadSubmittedAt: string;
  submittedGrouping?: string | null;
  submittedKendala?: string | null;
  cleanKendala: string;
  ticket: MonitoringTicket;
}

interface TempadResponsesModalProps {
  open: boolean;
  filters: DashboardFilters;
  userName: string;
  onClose: () => void;
  onOpenTicketDrawer: (
    ticket: MonitoringTicket,
    allTickets: MonitoringTicket[]
  ) => void;
  onApplySourceToSheet?: (source: "TEMPAD" | "TOKO" | "AC_AM") => void;
}

type RoleTab = "ALL" | "TOKO" | "AC_AM";

function formatWibShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

function getChoiceBadge(choice: string) {
  const u = choice.toUpperCase();
  if (u === "REQ BATAL") {
    return {
      cls: "border-red-800 bg-[#E31E24] text-white",
      icon: Ban,
    };
  }
  if (u === "TIDAK BISA POD") {
    return {
      cls: "border-amber-800 bg-amber-600 text-white",
      icon: PackageCheck,
    };
  }
  if (u === "AKAN DIKIRIM") {
    return {
      cls: "border-sky-800 bg-[#00529B] text-white",
      icon: Truck,
    };
  }
  if (u === "SELESAI KIRIM") {
    return {
      cls: "border-emerald-800 bg-emerald-700 text-white",
      icon: CheckCircle2,
    };
  }
  if (u === "DC BELUM KIRIM") {
    return {
      cls: "border-zinc-800 bg-zinc-700 text-white",
      icon: Clock,
    };
  }
  return {
    cls: "border-emerald-700 bg-emerald-50 text-emerald-900",
    icon: Store,
  };
}

function getMonitoringStatusCls(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "sudah batal" || s === "pembatalan selesai") {
    return "border-purple-800 bg-purple-700 text-white";
  }
  if (s === "pembatalan ditolak" || s === "pod ditolak") {
    return "border-red-800 bg-[#E31E24] text-white";
  }
  if (
    s === "selesai" ||
    s === "sudah dikirim" ||
    s === "titik sudah disesuaikan" ||
    s === "status pesanan sudah selesai"
  ) {
    return "border-emerald-800 bg-emerald-700 text-white";
  }
  if (s === "belum") {
    return "border-amber-500 bg-amber-100 text-amber-950";
  }
  return "border-blue-700 bg-blue-100 text-blue-950";
}

export function TempadResponsesModal({
  open,
  filters,
  userName,
  onClose,
  onOpenTicketDrawer,
  onApplySourceToSheet,
}: TempadResponsesModalProps) {
  const [roleTab, setRoleTab] = useState<RoleTab>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [scopeAllPics, setScopeAllPics] = useState<boolean>(
    filters.pic === "ALL"
  );
  const [searchQuery, setSearchQuery] = useState<string>(filters.q || "");

  const [items, setItems] = useState<TempadResponseItem[]>([]);
  const [counts, setCounts] = useState({
    totalAll: 0,
    tokoCount: 0,
    acAmCount: 0,
  });
  const [availableStatuses, setAvailableStatuses] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [sheetsStatus, setSheetsStatus] = useState<{
    enabled: boolean;
    googleDriveReady: boolean;
    spreadsheetUrl?: string | null;
    spreadsheetName?: string;
    lastStatus?: string;
    lastSyncWib?: string | null;
    lastError?: string | null;
    tabCounts?: Record<string, number>;
  } | null>(null);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [sheetsNotice, setSheetsNotice] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/integrations/sheets/status", { cache: "no-cache" })
      .then((r) => r.json())
      .then((data) => {
        if (active && data?.ok && data?.sheets) {
          setSheetsStatus(data.sheets);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, refreshTick]);

  async function handleSyncSheetsNow() {
    setSyncingSheets(true);
    setSheetsNotice(null);
    try {
      const res = await fetch("/api/integrations/sheets/sync-now", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        const msg =
          data?.error?.reason ||
          data?.error?.title ||
          "Gagal menyinkronkan Google Sheets.";
        setSheetsNotice(msg);
        return;
      }
      if (data.sheets) {
        setSheetsStatus(data.sheets);
        setSheetsNotice(
          `Berhasil sync 6 tab (2 hari) pada ${data.sheets.lastSyncWib || "barusan"}.`
        );
      }
    } catch {
      setSheetsNotice("Koneksi terputus saat sinkronisasi Google Sheets.");
    } finally {
      setSyncingSheets(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => searchRef.current?.focus(), 60);
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onEsc);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const ctrl = new AbortController();

    const params = new URLSearchParams();
    if (filters.dateMode === "RANGE") {
      params.set("dateFrom", filters.dateFrom);
      params.set("dateTo", filters.dateTo);
      params.set("tanggal", filters.dateTo);
    } else {
      params.set("tanggal", filters.tanggal);
      if (filters.includeYesterday) {
        params.set("includeYesterday", "1");
      }
    }
    if (!scopeAllPics && filters.pic && filters.pic !== "ALL") {
      params.set("pic", filters.pic);
    }

    const loadTimer = window.setTimeout(() => {
      setLoading(true);
      setErrorMsg(null);
      fetch(`/api/monitoring/tempad-responses?${params.toString()}`, {
        cache: "no-cache",
        signal: ctrl.signal,
      })
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          if (!data.ok) {
            throw new Error(
              data?.error?.reason ||
                data?.error?.title ||
                "Gagal memuat respon Anak Toko & AC/AM."
            );
          }
          setItems(Array.isArray(data.items) ? data.items : []);
          setCounts({
            totalAll: Number(data.totalAll ?? 0),
            tokoCount: Number(data.tokoCount ?? 0),
            acAmCount: Number(data.acAmCount ?? 0),
          });
          setAvailableStatuses(
            Array.isArray(data.availableStatuses) ? data.availableStatuses : []
          );
        })
        .catch((err) => {
          if (cancelled || (err as Error)?.name === "AbortError") return;
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Gagal mengambil respon Anak Toko & AC/AM."
          );
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimer);
      ctrl.abort();
    };
  }, [
    open,
    filters.dateMode,
    filters.dateFrom,
    filters.dateTo,
    filters.tanggal,
    filters.includeYesterday,
    filters.pic,
    scopeAllPics,
    refreshTick,
  ]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((entry) => {
      if (roleTab === "TOKO" && entry.actorRole !== "TOKO") return false;
      if (roleTab === "AC_AM" && entry.actorRole === "TOKO") return false;
      if (
        statusFilter !== "ALL" &&
        entry.ticket.status.trim().toLowerCase() !==
          statusFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const t = entry.ticket;
        const hay = [
          t.shipment,
          t.kode_toko ?? "",
          t.nama_toko ?? "",
          t.cabang ?? "",
          t.nama_konsumen ?? "",
          t.nama_ac ?? "",
          t.pic ?? "",
          t.grouping ?? "",
          t.kendala ?? "",
          t.status,
          entry.actorName,
          entry.tempadChoice,
          entry.cleanKendala,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, roleTab, statusFilter, searchQuery]);

  if (!open) return null;

  function copyAnswerSummary(entry: TempadResponseItem) {
    const t = entry.ticket;
    const roleLabel =
      entry.actorRole === "TOKO"
        ? `Anak Toko (${entry.actorName})`
        : `${entry.actorRole} (${entry.actorName})`;
    const reason =
      t.grouping || entry.submittedGrouping || entry.cleanKendala || t.kendala || "-";
    const summaryText = [
      `[${t.kode_toko || "-"} ${t.nama_toko || ""}] Shipment ${t.shipment} (${t.tipe}, SLA ${t.sla || "-"})`,
      `• Diisi oleh: ${roleLabel} (${formatWibShort(entry.tempadSubmittedAt)} WIB)`,
      `• Pilihan TemPad: ${entry.tempadChoice} | Status Monitoring: ${t.status}`,
      `• Alasan / Kendala: ${reason}${entry.cleanKendala && t.grouping ? ` — ${entry.cleanKendala}` : ""}`,
    ].join("\n");

    navigator.clipboard?.writeText(summaryText).catch(() => {});
    const k = `ans:${t.id}`;
    setCopiedKey(k);
    window.setTimeout(
      () => setCopiedKey((cur) => (cur === k ? null : cur)),
      1600
    );
  }

  function copyShipmentCode(shipment: string, id: number) {
    navigator.clipboard?.writeText(shipment).catch(() => {});
    const k = `ship:${id}`;
    setCopiedKey(k);
    window.setTimeout(
      () => setCopiedKey((cur) => (cur === k ? null : cur)),
      1300
    );
  }

  const ticketList = filteredItems.map((e) => e.ticket);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-2.5 sm:p-5 backdrop-blur-xs">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pesanan Sudah Diproses Anak Toko & AC/AM"
        className="relative z-10 flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-slate-50 shadow-[6px_6px_0px_#18181B]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-[#00529B] px-4 py-3 text-white sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#FFD100] px-2 py-0.5 text-[10.5px] font-black uppercase text-zinc-900">
                <Users className="h-3 w-3" aria-hidden="true" />
                Cek Cepat Respon Lapangan
              </span>
              <span className="text-xs font-bold text-blue-100">
                {filters.dateMode === "RANGE"
                  ? `${filters.dateFrom} s/d ${filters.dateTo}`
                  : `${filters.tanggal}${filters.includeYesterday ? " + Kemarin" : ""}`}
              </span>
            </div>
            <h2 className="mt-1 text-base font-black tracking-tight sm:text-lg">
              Pesanan Sudah Diisi Anak Toko &amp; AC / AM
            </h2>
            <p className="text-[11.5px] font-medium text-blue-100">
              Cek cepat siapa yang mengisi, status pesanannya apa, dan alasan/kendalanya saat ditanya atasan.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onApplySourceToSheet && (
              <button
                type="button"
                onClick={() => {
                  onApplySourceToSheet(roleTab === "ALL" ? "TEMPAD" : roleTab);
                  onClose();
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/30 bg-white/15 px-2.5 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
              >
                <span>Terapkan ke Filter Sheet</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              disabled={loading}
              aria-label="Segarkan daftar respon"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/30 bg-white/15 text-white hover:bg-white/25 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup jendela respon"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-900 hover:bg-[#FFE4E6] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Bar Akses Cepat Google Sheets Live (Auto-Push Rolling 2 Hari) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50/90 px-4 py-2 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-700 bg-emerald-700 px-2 py-0.5 text-[10.5px] font-black uppercase text-white">
              <FileSpreadsheet className="h-3 w-3" aria-hidden="true" />
              Google Sheets Live (2 Hari)
            </span>
            {sheetsStatus?.lastSyncWib ? (
              <span className="font-bold text-emerald-950">
                Terakhir sync: {sheetsStatus.lastSyncWib} • 6 Tab (Otomatis hapus &gt;2 hari)
              </span>
            ) : sheetsStatus && !sheetsStatus.googleDriveReady ? (
              <span className="font-semibold text-amber-900">
                Google Workspace belum terhubung di Railway Variables.
              </span>
            ) : (
              <span className="font-semibold text-emerald-900">
                Auto-sync aktif untuk data Hari Ini &amp; Kemarin (6 tab lengkap).
              </span>
            )}
            {sheetsNotice && (
              <span className="rounded bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-900 border border-emerald-300">
                {sheetsNotice}
              </span>
            )}
            {!sheetsNotice && sheetsStatus?.lastError && (
              <span className="rounded bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-800 border border-red-200">
                {sheetsStatus.lastError}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {sheetsStatus?.spreadsheetUrl && (
              <a
                href={sheetsStatus.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-emerald-600 px-2.5 text-[11px] font-black text-white shadow-[1.5px_1.5px_0px_#18181B] hover:bg-emerald-700"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span>Buka Spreadsheet</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleSyncSheetsNow}
              disabled={syncingSheets || (sheetsStatus !== null && !sheetsStatus.googleDriveReady)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-[11px] font-black text-zinc-900 shadow-[1.5px_1.5px_0px_#18181B] hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              {syncingSheets ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{syncingSheets ? "Menyinkronkan..." : "Sync Sheets"}</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "ALL",
                  label: `Semua (${counts.totalAll})`,
                  icon: Users,
                },
                {
                  id: "TOKO",
                  label: `Anak Toko (${counts.tokoCount})`,
                  icon: Store,
                },
                {
                  id: "AC_AM",
                  label: `AC / AM (${counts.acAmCount})`,
                  icon: Briefcase,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = roleTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleTab(tab.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? "border-zinc-900 bg-[#FFD100] text-zinc-900 shadow-[1px_1px_0px_#18181B]"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}

            {filters.pic && filters.pic !== "ALL" && (
              <button
                type="button"
                onClick={() => setScopeAllPics((v) => !v)}
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition cursor-pointer ${
                  scopeAllPics
                    ? "border-[#00529B] bg-blue-50 text-[#00529B]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>
                  {scopeAllPics
                    ? `Tampilkan: Semua PIC`
                    : `Khusus PIC: ${filters.pic || userName}`}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status monitoring"
              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800 focus:border-[#00529B] focus:outline-none"
            >
              <option value="ALL">Semua Status ({items.length})</option>
              {availableStatuses.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>

            <div className="relative w-56 sm:w-72">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari shipment / kode toko / alasan..."
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white pl-8 pr-2.5 text-xs font-bold text-zinc-900 placeholder:font-normal placeholder:text-zinc-400 focus:border-[#00529B] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Body List */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {errorMsg ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-bold text-red-700">
              {errorMsg}
            </div>
          ) : loading && items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#00529B]" />
              <p className="text-xs font-bold text-slate-600">
                Mengambil data pesanan yang sudah diisi Anak Toko &amp; AC/AM...
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
              <Inbox className="h-10 w-10 text-slate-300" />
              <p className="text-sm font-black text-slate-800">
                Belum ada pesanan yang diisi Anak Toko / AC-AM pada filter ini
              </p>
              <p className="text-xs text-slate-500">
                Coba ubah filter pencarian, status, atau aktifkan &ldquo;Tampilkan Semua PIC&rdquo;.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredItems.map((entry) => {
                const t = entry.ticket;
                const choiceBadge = getChoiceBadge(entry.tempadChoice);
                const ChoiceIcon = choiceBadge.icon;
                const isToko = entry.actorRole === "TOKO";
                const reasonText =
                  t.grouping?.trim() ||
                  entry.submittedGrouping?.trim() ||
                  "";
                const descText =
                  entry.cleanKendala?.trim() || t.kendala?.trim() || "";

                return (
                  <article
                    key={`${t.tanggal}-${t.tipe}-${t.shipment}-${t.id}`}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs transition hover:border-[#00529B]/50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      {/* Kiri: Pelapor, Shipment, Toko, Alasan & Kendala */}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        {/* Baris 1: Role Pelapor + Pilihan TemPad + Status Monitoring */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-black ${
                              isToko
                                ? "bg-emerald-700 text-white"
                                : "bg-[#00529B] text-white"
                            }`}
                          >
                            {isToko ? (
                              <Store className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Briefcase className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>
                              {isToko ? "ANAK TOKO" : entry.actorRole}:{" "}
                              {entry.actorName}
                              {entry.actorPosition &&
                              entry.actorPosition !== entry.actorRole
                                ? ` (${entry.actorPosition})`
                                : ""}
                            </span>
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-black ${choiceBadge.cls}`}
                          >
                            <ChoiceIcon className="h-3 w-3" aria-hidden="true" />
                            <span>Pilihan: {entry.tempadChoice}</span>
                          </span>

                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-black ${getMonitoringStatusCls(
                              t.status
                            )}`}
                          >
                            Status Monitoring: {t.status}
                          </span>

                          <span className="font-mono text-[10.5px] font-bold text-slate-400">
                            {formatWibShort(entry.tempadSubmittedAt)} WIB
                          </span>
                        </div>

                        {/* Baris 2: Shipment + Toko + Cabang + Konsumen + SLA */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                          <button
                            type="button"
                            onClick={() => copyShipmentCode(t.shipment, t.id)}
                            title="Salin nomor shipment"
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-xs font-black text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <span>{t.shipment}</span>
                            {copiedKey === `ship:${t.id}` ? (
                              <Check className="h-3 w-3 text-emerald-700" />
                            ) : (
                              <Copy className="h-3 w-3 text-slate-400" />
                            )}
                          </button>

                          <span className="font-bold text-[#00529B]">
                            [{t.kode_toko || "-"}] {t.nama_toko || "-"}
                          </span>

                          <span className="text-[11px] font-semibold text-slate-500">
                            {t.cabang || "-"} • PIC: {t.pic || "-"}
                          </span>

                          {t.nama_konsumen && (
                            <span className="text-[11px] font-bold text-slate-800">
                              Konsumen: {t.nama_konsumen}
                            </span>
                          )}

                          {t.sla && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-extrabold text-slate-700">
                              SLA {t.sla}
                            </span>
                          )}
                        </div>

                        {/* Baris 3: Alasan / Grouping & Keterangan (Jawaban "Pesanan Ini Kenapa") */}
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-xs">
                          {reasonText && (
                            <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-extrabold text-[#00529B]">
                              Alasan: {reasonText}
                            </span>
                          )}
                          <span className="min-w-0 flex-1 font-medium text-slate-800">
                            {descText || (
                              <span className="italic text-slate-400">
                                Tidak ada catatan tambahan
                              </span>
                            )}
                          </span>
                          {t.kondisi_motor && (
                            <span className="rounded bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-600 ring-1 ring-slate-200">
                              Motor: {t.kondisi_motor}
                              {typeof t.jumlah_personil === "number"
                                ? ` • ${t.jumlah_personil} org`
                                : ""}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Kanan: Tombol Salin Jawaban + Detail & Edit */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyAnswerSummary(entry)}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition cursor-pointer ${
                            copiedKey === `ans:${t.id}`
                              ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {copiedKey === `ans:${t.id}` ? (
                            <>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Salin Jawaban</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenTicketDrawer(t, ticketList)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2.5 text-xs font-black text-zinc-900 hover:bg-amber-300 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Detail</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-white px-4 py-2 text-[11px] font-bold text-slate-500 sm:px-5">
          <span>
            Menampilkan {filteredItems.length.toLocaleString("id-ID")} dari{" "}
            {items.length.toLocaleString("id-ID")} pesanan terproses TemPad
          </span>
          <span>Klik &ldquo;Salin Jawaban&rdquo; untuk langsung kirim ke atasan</span>
        </div>
      </div>
    </div>
  );
}
