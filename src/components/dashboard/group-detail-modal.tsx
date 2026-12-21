"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  MessageCircle,
  MessageSquare,
  Pencil,
  Save,
  Store,
  UserCheck,
  X,
} from "lucide-react";
import type { StoreGroupDetail } from "@/types/database";
import type { DashboardFilters } from "@/components/dashboard/filter-bar";
import type {
  ContactPhoneUpdatedPayload,
  WaChatTarget,
} from "@/components/dashboard/wa-chat-modal";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FriendlyError } from "@/lib/error-messages";
import {
  parseKendalaTag,
  parseTicketUpdateSource,
} from "@/lib/ticket-source";
import { getEffectiveSlaDisplay } from "@/lib/day-sla";
import { formatJamColon, formatJamRange } from "@/lib/utils";
import type { MonitoringTicket } from "@/types/database";

export interface SelectedGroupTarget {
  mode: "ac" | "store";
  title: string;
  cabang: string;
  pic: string;
  nama_ac?: string;
  no_ac?: string | null;
  kode_toko?: string;
  nama_am?: string | null;
  no_am?: string | null;
  total_toko?: number;
  total_shipment: number;
  pending_shipment: number;
}

interface GroupDetailModalProps {
  target: SelectedGroupTarget | null;
  filters: DashboardFilters;
  hideSampaiTujuan?: boolean;
  refreshTrigger: number;
  onClose: () => void;
  onSelectTicketForEdit: (
    ticket: MonitoringTicket,
    siblings: MonitoringTicket[]
  ) => void;
  onOpenWaChat?: (waTarget: WaChatTarget) => void;
  onContactUpdated?: (payload: ContactPhoneUpdatedPayload) => void;
}

function isFinishedTicketStatus(status: string | null | undefined): boolean {
  const s = (status ?? "").trim().toLowerCase();
  return (
    s === "selesai" ||
    s === "done" ||
    s === "closed" ||
    s === "sudah batal" ||
    s === "sudah dikirim"
  );
}

function getStatusVariant(
  status: string
): "danger" | "warning" | "info" | "success" | "neutral" {
  const s = status.toLowerCase();
  if (isFinishedTicketStatus(s)) return "success";
  if (s === "belum") return "danger";
  if (s.includes("eskalasi")) return "warning";
  if (s.includes("proses") || s.includes("menunggu")) return "info";
  return "neutral";
}

function getSlaVariant(sla: string | null): "danger" | "warning" | "neutral" {
  if (!sla) return "neutral";
  if (sla.startsWith("7.") || sla.startsWith("6.")) return "danger";
  if (sla.startsWith("4.") || sla.startsWith("5.")) return "warning";
  return "neutral";
}

function CopyMiniButton({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;

  async function doCopy() {
    try {
      await navigator.clipboard.writeText(value!);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Abaikan jika clipboard diblokir
    }
  }

  return (
    <button
      type="button"
      onClick={doCopy}
      className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-xs font-bold text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#DBEAFE] cursor-pointer"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-700" />
          <span className="text-emerald-800">Tersalin</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-[#00529B]" />
          <span>
            {label}: <span className="font-mono">{value}</span>
          </span>
        </>
      )}
    </button>
  );
}

export function GroupDetailModal({
  target,
  filters,
  hideSampaiTujuan = false,
  refreshTrigger,
  onClose,
  onSelectTicketForEdit,
  onOpenWaChat,
  onContactUpdated,
}: GroupDetailModalProps) {
  if (!target) return null;

  const modalKey = [
    target.mode,
    target.cabang,
    target.nama_ac ?? target.kode_toko ?? target.title,
    filters.tanggal,
    filters.tipe,
    filters.jam,
    filters.sla,
    filters.status,
    filters.pic,
    hideSampaiTujuan ? "1" : "0",
  ].join("|");

  return (
    <GroupDetailModalInner
      key={modalKey}
      target={target}
      filters={filters}
      hideSampaiTujuan={hideSampaiTujuan}
      refreshTrigger={refreshTrigger}
      onClose={onClose}
      onSelectTicketForEdit={onSelectTicketForEdit}
      onOpenWaChat={onOpenWaChat}
      onContactUpdated={onContactUpdated}
    />
  );
}

interface GroupDetailModalInnerProps {
  target: SelectedGroupTarget;
  filters: DashboardFilters;
  hideSampaiTujuan: boolean;
  refreshTrigger: number;
  onClose: () => void;
  onSelectTicketForEdit: (
    ticket: MonitoringTicket,
    siblings: MonitoringTicket[]
  ) => void;
  onOpenWaChat?: (waTarget: WaChatTarget) => void;
  onContactUpdated?: (payload: ContactPhoneUpdatedPayload) => void;
}

function GroupDetailModalInner({
  target,
  filters,
  hideSampaiTujuan,
  refreshTrigger,
  onClose,
  onSelectTicketForEdit,
  onOpenWaChat,
  onContactUpdated,
}: GroupDetailModalInnerProps) {
  const [stores, setStores] = useState<StoreGroupDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [truncated, setTruncated] = useState(false);
  const [latestPullJam, setLatestPullJam] = useState<string | null>(null);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [detailedMode, setDetailedMode] = useState(target.mode === "store");
  const [expandedStores, setExpandedStores] = useState<Set<string>>(new Set());
  const [showCompletedStores, setShowCompletedStores] = useState(false);
  const [showCompletedTicketsByStore, setShowCompletedTicketsByStore] = useState<
    Set<string>
  >(new Set());
  const [copiedWa, setCopiedWa] = useState(false);
  const [editedNoAc, setEditedNoAc] = useState<string | null>(null);
  const [editingAcPhone, setEditingAcPhone] = useState(false);
  const [acPhoneDraft, setAcPhoneDraft] = useState("");
  const [savingAcPhone, setSavingAcPhone] = useState(false);
  const [acPhoneFeedback, setAcPhoneFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      mode: target.mode,
      tanggal: filters.tanggal,
      tipe: filters.tipe,
      jam: filters.jam,
      sla: filters.sla,
      status: filters.status,
      pic: filters.pic,
      cabang: target.cabang,
      hideSampaiTujuan: hideSampaiTujuan ? "1" : "0",
    });
    if (target.mode === "ac" && target.nama_ac) {
      params.set("nama_ac", target.nama_ac);
    }
    if (target.mode === "store" && target.kode_toko) {
      params.set("kode_toko", target.kode_toko);
    }

    fetch(`/api/monitoring/group-detail?${params.toString()}`)
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;

        if (!res.ok || !data.ok) {
          setError(
            data.error ?? {
              title: "Gagal Memuat Detail",
              reason: "Terjadi kendala saat mengambil daftar toko & shipment.",
              action: "Tutup popup lalu klik baris lagi.",
            }
          );
          return;
        }

        const loadedStores = (data.stores ?? []) as StoreGroupDetail[];
        setError(null);
        setStores(loadedStores);
        setTruncated(Boolean(data.truncated));
        setLatestPullJam(data.latestPullJam ?? null);

        if (target.mode === "store" && loadedStores.length > 0) {
          setDetailedMode(true);
          setExpandedStores(new Set(loadedStores.map((s) => s.kode_toko)));
        }
      })
      .catch(() => {
        if (!active) return;
        setError({
          title: "Koneksi Terputus",
          reason: "Browser gagal mengambil detail toko & shipment.",
          action: "Periksa koneksi internet Anda lalu coba lagi.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [target, filters, hideSampaiTujuan, refreshTrigger]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const firstStore = stores[0];
  const resolvedNoAc = editedNoAc ?? target.no_ac ?? firstStore?.no_ac ?? null;
  const resolvedNoAm = target.no_am || firstStore?.no_am || null;
  const resolvedNoToko = firstStore?.no_toko || null;

  async function handleSaveAcPhone() {
    const cleaned = acPhoneDraft.trim();
    const digits = cleaned.replace(/\D/g, "");
    if (digits.length < 8) {
      setAcPhoneFeedback("Minimal 8 digit nomor WhatsApp.");
      return;
    }

    const namaAcResolved =
      target.nama_ac || firstStore?.nama_ac || target.title;
    const namaAmResolved = target.nama_am || firstStore?.nama_am || null;
    setSavingAcPhone(true);
    setAcPhoneFeedback(null);
    try {
      const res = await fetch("/api/contacts/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "ac",
          cabang: target.cabang,
          namaAc: namaAcResolved,
          namaAm: namaAmResolved,
          kodeToko:
            target.mode === "store"
              ? target.kode_toko || firstStore?.kode_toko || null
              : null,
          phone: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setAcPhoneFeedback(
          data?.error?.reason || "Gagal menyimpan nomor AC baru."
        );
        return;
      }

      const savedPhone = String(data.phone ?? cleaned);
      setEditedNoAc(savedPhone);
      setEditingAcPhone(false);
      setStores((prev) =>
        prev.map((st) => ({
          ...st,
          no_ac: savedPhone,
        }))
      );
      setAcPhoneFeedback(`No. AC disimpan (${savedPhone}) untuk semua PIC!`);
      onContactUpdated?.({
        scope: "ac",
        cabang: target.cabang,
        namaAc: namaAcResolved,
        namaAm: namaAmResolved,
        kodeToko:
          target.mode === "store"
            ? target.kode_toko || firstStore?.kode_toko || null
            : null,
        phone: savedPhone,
        updatedBy: String(data.updatedBy ?? "PIC HO"),
        updatedStoresCount: Number(data.updatedStoresCount ?? 0),
        updatedTicketsCount: Number(data.updatedTicketsCount ?? 0),
      });
    } catch {
      setAcPhoneFeedback("Koneksi gagal saat menyimpan nomor AC.");
    } finally {
      setSavingAcPhone(false);
    }
  }

  function toggleAllDetail() {
    if (detailedMode) {
      setDetailedMode(false);
      setExpandedStores(new Set());
    } else {
      setDetailedMode(true);
      setExpandedStores(new Set(stores.map((s) => s.kode_toko)));
    }
  }

  function toggleStore(code: string) {
    setExpandedStores((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  function toggleCompletedTicketsInStore(code: string) {
    setShowCompletedTicketsByStore((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function handleCopyWaSummary() {
    if (stores.length === 0 || !target) return;
    const lines = [
      `Halo ${target.mode === "ac" ? `Bapak/Ibu ${target.title}` : `Tim Toko ${target.title}`} (${target.cabang}),`,
      `Mohon bantu pengecekan pesanan SAPA Pending tanggal ${filters.tanggal}:`,
      "",
      ...stores.slice(0, 20).map(
        (s, idx) =>
          `${idx + 1}. ${s.kode_toko} - ${s.nama_toko}: ${s.pending_shipment} pending (Total ${s.total_shipment} shipment${s.max_sla ? `, SLA: ${s.max_sla}` : ""})`
      ),
    ];
    if (stores.length > 20) {
      lines.push(`... dan ${stores.length - 20} toko lainnya.`);
    }
    lines.push("", "Terima kasih.");

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      // Abaikan jika clipboard diblokir
    }
  }

  const allShipments = stores.flatMap((s) => s.tickets);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/55 p-3 sm:p-5">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detail ${target.title}`}
        className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-[#FFFDF5] shadow-[6px_6px_0px_#18181B]"
      >
        {/* Header Kuning Alfamart */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-zinc-900 bg-[#FFD100] px-5 py-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">
                {target.mode === "ac" ? "AREA COORDINATOR (AC)" : "TOKO"}
              </Badge>
              <Badge variant="neutral">{target.cabang}</Badge>
              <Badge variant="warning">PIC: {target.pic}</Badge>
              {latestPullJam ? (
                <Badge variant="neutral">
                  Tarikan Terbaru: {formatJamColon(latestPullJam)}
                </Badge>
              ) : null}
            </div>
            <h2 className="flex items-center gap-2 text-lg font-black text-zinc-900">
              {target.mode === "ac" ? (
                <UserCheck className="h-5 w-5 text-[#00529B]" />
              ) : (
                <Store className="h-5 w-5 text-[#00529B]" />
              )}
              <span>{target.title}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-zinc-800">
              {target.mode === "ac" ? (
                <span>
                  {stores.length > 0 ? stores.length : target.total_toko ?? 0}{" "}
                  Toko &bull;
                </span>
              ) : null}
              <span>{target.total_shipment.toLocaleString("id-ID")} Total Shipment</span>
              <span>&bull;</span>
              <span className="text-[#E31E24]">
                {target.pending_shipment.toLocaleString("id-ID")} Pending
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup popup"
            className="rounded-lg border-2 border-zinc-900 bg-white p-1.5 text-zinc-900 hover:bg-[#FFE4E6] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Bar Kontak Cepat + Switcher Simpel / Diperjelas */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-white px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <CopyMiniButton label="No AC" value={resolvedNoAc} />
            {editingAcPhone ? (
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border-2 border-zinc-900 bg-amber-50 px-2 py-1 shadow-[2px_2px_0px_#18181B]">
                <input
                  type="tel"
                  value={acPhoneDraft}
                  onChange={(e) => setAcPhoneDraft(e.target.value)}
                  placeholder="No. WA AC baru..."
                  aria-label="Edit Nomor WhatsApp AC"
                  className="h-7 w-36 rounded border border-zinc-400 bg-white px-2 font-mono text-xs font-bold text-zinc-900 focus:border-[#00529B] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingAcPhone}
                  onClick={() => void handleSaveAcPhone()}
                  className="inline-flex h-7 items-center gap-1 rounded bg-[#00529B] px-2 text-[11px] font-black text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {savingAcPhone ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  <span>Simpan</span>
                </button>
                <button
                  type="button"
                  disabled={savingAcPhone}
                  onClick={() => {
                    setEditingAcPhone(false);
                    setAcPhoneFeedback(null);
                  }}
                  className="inline-flex h-7 items-center rounded border border-zinc-300 bg-white px-2 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAcPhoneDraft(resolvedNoAc ?? "");
                  setAcPhoneFeedback(null);
                  setEditingAcPhone(true);
                }}
                title="Perbarui Nomor AC untuk dipakai bersama semua PIC"
                className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFFDF5] px-2.5 py-1 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFD100] cursor-pointer"
              >
                <Pencil className="h-3 w-3 text-[#00529B]" />
                <span>{resolvedNoAc ? "Ubah No AC" : "Isi No AC"}</span>
              </button>
            )}
            <CopyMiniButton label="No AM" value={resolvedNoAm} />
            {target.mode === "store" ? (
              <CopyMiniButton label="No Toko" value={resolvedNoToko} />
            ) : null}
            {acPhoneFeedback && (
              <span className="inline-flex items-center rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                {acPhoneFeedback}
              </span>
            )}

            <Button
              variant="outline"
              size="sm"
              disabled={loading || stores.length === 0}
              onClick={() => void handleCopyWaSummary()}
            >
              {copiedWa ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                  Tersalin ke WA!
                </>
              ) : (
                <>
                  <MessageSquare className="h-3.5 w-3.5 text-emerald-700" />
                  Copy Rekap WA
                </>
              )}
            </Button>

            {onOpenWaChat ? (
              <button
                type="button"
                disabled={loading || stores.length === 0}
                onClick={() => {
                  onOpenWaChat({
                    mode: target.mode === "store" ? "store" : "ac",
                    cabang: target.cabang,
                    namaAc:
                      target.nama_ac ||
                      firstStore?.nama_ac ||
                      target.title,
                    noAc: resolvedNoAc,
                    namaAm: target.nama_am || firstStore?.nama_am || null,
                    noAm: resolvedNoAm,
                    kodeToko:
                      target.mode === "store"
                        ? target.kode_toko || firstStore?.kode_toko
                        : null,
                    namaToko:
                      target.mode === "store" ? firstStore?.nama_toko : null,
                    noToko: resolvedNoToko,
                    totalToko: stores.length,
                    totalShipment: target.total_shipment,
                    totalPending: target.pending_shipment,
                    tarikanTerbaru: latestPullJam,
                    preloadedStores: stores,
                  });
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#25D366] px-3 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] hover:bg-[#1EBE5D] disabled:opacity-50 cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Chat WA AC Langsung
              </button>
            ) : null}
          </div>

          <Button
            variant={detailedMode ? "primary" : "yellow"}
            size="sm"
            disabled={loading || stores.length === 0}
            onClick={toggleAllDetail}
          >
            {detailedMode ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Persimpel (Per Toko)
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                Perjelas Semua Shipment
              </>
            )}
          </Button>
        </div>

        {/* Body List Toko / Shipment */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {error ? (
            <AlertBanner
              variant="error"
              title={error.title}
              description={error.reason}
              actionHint={error.action}
            />
          ) : null}

          {truncated ? (
            <AlertBanner
              variant="warning"
              title="Menampilkan 400 Shipment Pertama"
              description="Untuk menjaga kecepatan akses, daftar detail dibatasi 400 shipment paling prioritas. Gunakan filter Jam/SLA atau tab 'Per Shipment' untuk melihat sisanya."
            />
          ) : null}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm font-bold text-[#00529B]">
              <Loader2 className="h-5 w-5 animate-spin" />
              Memuat rincian toko &amp; shipment...
            </div>
          ) : stores.length === 0 ? (
            <div className="py-10 text-center text-sm font-bold text-zinc-500">
              Tidak ada rincian shipment yang ditemukan untuk filter ini.
            </div>
          ) : (
            (() => {
              const activeStores = stores.filter(
                (s) => s.pending_shipment > 0
              );
              const completedStores = stores.filter(
                (s) => s.pending_shipment === 0
              );

              const renderStoreCard = (store: StoreGroupDetail) => {
                const isExpanded = expandedStores.has(store.kode_toko);
                const activeTickets = store.tickets.filter(
                  (t) => !isFinishedTicketStatus(t.status)
                );
                const finishedTickets = store.tickets.filter((t) =>
                  isFinishedTicketStatus(t.status)
                );
                const hasMixedStatuses =
                  activeTickets.length > 0 && finishedTickets.length > 0;
                const showFinishedTickets = showCompletedTicketsByStore.has(
                  store.kode_toko
                );
                const visibleTickets = hasMixedStatuses
                  ? showFinishedTickets
                    ? [...activeTickets, ...finishedTickets]
                    : activeTickets
                  : store.tickets;

                return (
                <div
                  key={store.kode_toko}
                  className="overflow-hidden rounded-xl border-2 border-zinc-900 bg-white shadow-[2px_2px_0px_#18181B]"
                >
                  {/* Header Baris Toko (Selalu Ringkas) */}
                  <button
                    type="button"
                    onClick={() => toggleStore(store.kode_toko)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[#FFF8D6] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#00529B]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-black text-[#00529B]">
                            {store.kode_toko}
                          </span>
                          <span className="text-sm font-extrabold text-zinc-900">
                            {store.nama_toko}
                          </span>
                        </div>
                        {store.no_toko ? (
                          <span className="text-[11px] font-semibold text-zinc-500">
                            No Toko: {store.no_toko}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(store.first_jam || store.last_jam) ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-[#FFFDF5] px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-700">
                          <Clock className="h-3 w-3 text-[#00529B]" />
                          {formatJamRange(store.first_jam, store.last_jam)}
                        </span>
                      ) : null}
                      {store.max_sla ? (
                        <Badge variant={getSlaVariant(store.max_sla)}>
                          {store.max_sla}
                        </Badge>
                      ) : null}
                      <Badge variant="neutral">
                        {store.total_shipment} Ship
                      </Badge>
                      <Badge
                        variant={
                          store.pending_shipment > 0 ? "danger" : "success"
                        }
                      >
                        {store.pending_shipment > 0
                          ? `${store.pending_shipment} Pending`
                          : "Selesai Semua"}
                      </Badge>
                    </div>
                  </button>

                  {/* Detail Shipment di Dalam Toko (Saat Diperjelas) */}
                  {isExpanded ? (
                    <div className="border-t-2 border-zinc-900 bg-[#FFFDF5] p-3">
                      <div className="overflow-x-auto rounded-lg border-2 border-zinc-900 bg-white">
                        <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                          <thead className="bg-zinc-900 text-[10px] font-black uppercase text-white">
                            <tr>
                              <th className="px-2.5 py-2">Jam Muncul / Tipe</th>
                              <th className="px-2.5 py-2">Shipment</th>
                              <th className="px-2.5 py-2">SLA</th>
                              <th className="px-2.5 py-2">Status Pusat</th>
                              <th className="px-2.5 py-2">Status PIC</th>
                              <th className="px-2.5 py-2">Kendala</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-200">
                            {visibleTickets.map((t) => {
                              const updSrc = parseTicketUpdateSource(t.updated_by);
                              const kndTag = parseKendalaTag(t.kendala);
                              return (
                                <tr
                                  key={t.id}
                                  onClick={() =>
                                    onSelectTicketForEdit(t, allShipments)
                                  }
                                  className="cursor-pointer transition-colors hover:bg-[#FFD100]/40"
                                  title="Klik untuk edit status & kendala shipment ini"
                                >
                                <td
                                  className="whitespace-nowrap px-2.5 py-2"
                                  title={
                                    t.jam_history && t.jam_history.length > 0
                                      ? `Muncul di pembaruan jam: ${t.jam_history.map(formatJamColon).join(", ")}`
                                      : undefined
                                  }
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-bold text-zinc-900">
                                      {formatJamRange(
                                        t.first_jam,
                                        t.last_jam,
                                        t.jam
                                      )}
                                    </span>
                                    <Badge
                                      variant={t.tipe === "DS" ? "info" : "neutral"}
                                      className="px-1.5 py-0 text-[10px]"
                                    >
                                      {t.tipe}
                                    </Badge>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                                    {t.jam_count && t.jam_count > 1 ? (
                                      <span className="rounded bg-[#DBEAFE] px-1 py-0.5 text-[#00529B]">
                                        {t.jam_count}x
                                      </span>
                                    ) : null}
                                    {t.is_in_latest_pull === false &&
                                    t.latest_pull_jam ? (
                                      <span className="rounded bg-amber-100 px-1 py-0.5 text-amber-900">
                                        Hilang di{" "}
                                        {formatJamColon(t.latest_pull_jam)}
                                      </span>
                                    ) : null}
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-2.5 py-2 font-mono font-bold text-[#00529B]">
                                  {t.shipment}
                                </td>
                                <td className="whitespace-nowrap px-2.5 py-2">
                                  {(() => {
                                    const eff = getEffectiveSlaDisplay(t);
                                    return (
                                      <Badge
                                        variant={
                                          eff.isDaySla
                                            ? "danger"
                                            : getSlaVariant(t.sla)
                                        }
                                        title={eff.tooltip || undefined}
                                        className="px-1.5 py-0 text-[10px]"
                                      >
                                        {eff.label}
                                      </Badge>
                                    );
                                  })()}
                                </td>
                                <td className="whitespace-nowrap px-2.5 py-2 font-semibold text-zinc-700">
                                  {t.status_order_pusat ?? "-"}
                                </td>
                                <td className="whitespace-nowrap px-2.5 py-2">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <Badge
                                      variant={getStatusVariant(t.status)}
                                      className="px-1.5 py-0 text-[10px]"
                                    >
                                      {t.status}
                                    </Badge>
                                    {updSrc.kind === "TOKO" ? (
                                      <span
                                        title={updSrc.raw}
                                        className="rounded border border-emerald-700 bg-emerald-100 px-1 py-0 text-[10px] font-black text-emerald-900"
                                      >
                                        Toko
                                      </span>
                                    ) : updSrc.kind === "AC" ||
                                      updSrc.kind === "AM" ? (
                                      <span
                                        title={updSrc.raw}
                                        className="rounded border border-blue-700 bg-blue-100 px-1 py-0 text-[10px] font-black text-blue-900"
                                      >
                                        {updSrc.kind}
                                      </span>
                                    ) : null}
                                  </div>
                                </td>
                                <td className="max-w-[190px] px-2.5 py-2 text-zinc-700">
                                  {kndTag.tag ? (
                                    <span
                                      className={`mr-1 inline-block rounded px-1 py-0 text-[9px] font-black ${
                                        kndTag.tag === "REQ BATAL"
                                          ? "bg-[#E31E24] text-white"
                                          : kndTag.tag === "TIDAK BISA POD"
                                            ? "bg-amber-600 text-white"
                                            : "bg-zinc-200 text-zinc-900"
                                      }`}
                                    >
                                      {kndTag.tag}
                                    </span>
                                  ) : null}
                                  {kndTag.cleanText ? (
                                    <span
                                      className="block truncate"
                                      title={t.kendala ?? ""}
                                    >
                                      {kndTag.cleanText}
                                    </span>
                                  ) : t.grouping ? (
                                    <span className="block truncate font-semibold text-zinc-600">
                                      {t.grouping}
                                    </span>
                                  ) : !kndTag.tag ? (
                                    <span className="italic text-zinc-400">
                                      Klik edit...
                                    </span>
                                  ) : null}
                                  {t.updated_by ? (
                                    <span className="block truncate text-[10px] font-semibold text-zinc-400">
                                      {t.updated_by}
                                    </span>
                                  ) : null}
                                </td>
                              </tr>
                              );
                            })}
                            {hasMixedStatuses ? (
                              <tr className="bg-emerald-50/70">
                                <td colSpan={6} className="px-3 py-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleCompletedTicketsInStore(
                                        store.kode_toko
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 hover:underline cursor-pointer"
                                  >
                                    {showFinishedTickets ? (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5" />
                                    )}
                                    {showFinishedTickets
                                      ? `Sembunyikan ${finishedTickets.length} shipment selesai`
                                      : `Tampilkan ${finishedTickets.length} shipment sudah diselesaikan (diminimalkan)`}
                                  </button>
                                </td>
                              </tr>
                            ) : null}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
              };

              return (
                <>
                  {activeStores.map(renderStoreCard)}
                  {completedStores.length > 0 ? (
                    <div className="rounded-xl border-2 border-dashed border-emerald-700 bg-emerald-50/60 p-3 space-y-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setShowCompletedStores((prev) => !prev)
                        }
                        className="flex w-full items-center justify-between gap-2 text-left text-xs font-black uppercase tracking-wide text-emerald-900 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {showCompletedStores ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                          Toko Sudah Selesai Semua ({completedStores.length} toko)
                        </span>
                        <span className="text-[11px] font-bold normal-case text-emerald-800">
                          {showCompletedStores
                            ? "Klik untuk minimize"
                            : "Klik untuk lihat"}
                        </span>
                      </button>
                      {showCompletedStores ? (
                        <div className="space-y-2.5">
                          {completedStores.map(renderStoreCard)}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </>
              );
            })()
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t-2 border-zinc-900 bg-white px-5 py-3 text-xs">
          <span className="font-bold text-zinc-500">
            Klik nama toko untuk buka/tutup shipment &bull; Klik shipment untuk edit.
          </span>
          <Button size="sm" variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}
