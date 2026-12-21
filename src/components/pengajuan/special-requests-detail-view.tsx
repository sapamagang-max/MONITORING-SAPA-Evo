"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Expand,
  ExternalLink,
  FileText,
  GripHorizontal,
  Inbox,
  Loader2,
  MessageSquareShare,
  PackageCheck,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Store,
  Tag,
  Truck,
  User,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  buildProofDownloadFilename,
  startProofImageDrag,
} from "@/components/pengajuan/proof-photo-cell";
import { getEffectiveSlaDisplay } from "@/lib/day-sla";
import { formatJamColon } from "@/lib/utils";
import { parseTicketUpdateSource } from "@/lib/ticket-source";
import {
  getActiveNodesForKind,
  getStatusMonitoringPillClasses,
  getWorkflowToneMeta,
} from "@/lib/workflow-status";
import type {
  SpecialRequestItem,
  SpecialRequestKind,
  WorkflowNode,
} from "@/types/database";

export interface RowUpdatePayload {
  action?: string;
  nodeId?: string;
  status?: string;
  grouping?: string;
  clearGrouping?: boolean;
  kendala?: string;
}

export function getAcReasonLabel(item: SpecialRequestItem): string {
  const fromSub = (item.ac_sub_category ?? "").trim();
  if (fromSub) return fromSub;
  const fromGrouping = (item.grouping ?? "").trim();
  if (fromGrouping) return fromGrouping;
  return "";
}

export function getAcCleanDescription(item: SpecialRequestItem): string {
  const clean = (item.clean_kendala ?? "").trim();
  if (clean) return clean;
  const raw = (item.kendala ?? "").trim();
  if (!raw) return "";
  return raw
    .replace(/^\[[^\]]+\]\s*/, "")
    .replace(/^\([^)]+\)\s*/, "")
    .trim();
}

interface SpecialRequestsDetailViewProps {
  items: SpecialRequestItem[];
  workflowNodes: WorkflowNode[];
  statusDropdownChoices: string[];
  groupingChoices: string[];
  savingRowIds: Record<number, boolean>;
  savedRowIds: Record<number, boolean>;
  rowErrors: Record<number, string>;
  kendalaDrafts: Record<number, string>;
  copiedId: number | null;
  copiedDescId: number | null;
  onCopyShipment: (item: SpecialRequestItem) => void;
  onCopyDescription: (item: SpecialRequestItem, text: string) => void;
  onSubmitRowUpdate: (
    item: SpecialRequestItem,
    payload: RowUpdatePayload
  ) => Promise<void>;
  onKendalaChange: (item: SpecialRequestItem, nextVal: string) => void;
  onFlushKendalaSave: (item: SpecialRequestItem) => void;
  onOpenPreviewProof: (item: SpecialRequestItem) => void;
  onOpenReplyWa?: (item: SpecialRequestItem) => void;
  isFullMode?: boolean;
  embedded?: boolean;
}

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

function getKindVisual(kind: SpecialRequestKind) {
  switch (kind) {
    case "REQ_BATAL":
      return {
        label: "REQ BATAL",
        badgeCls: "border-red-900 bg-[#E31E24] text-white",
        accentBorder: "border-l-[#E31E24]",
        icon: Ban,
      };
    case "TIDAK_BISA_POD":
      return {
        label: "TIDAK BISA POD",
        badgeCls: "border-amber-900 bg-amber-600 text-white",
        accentBorder: "border-l-amber-500",
        icon: PackageCheck,
      };
    case "AKAN_DIKIRIM":
      return {
        label: "AKAN DIKIRIM",
        badgeCls: "border-sky-900 bg-[#00529B] text-white",
        accentBorder: "border-l-[#00529B]",
        icon: Truck,
      };
    case "SELESAI_KIRIM":
      return {
        label: "SELESAI KIRIM",
        badgeCls: "border-emerald-900 bg-emerald-700 text-white",
        accentBorder: "border-l-emerald-600",
        icon: CheckCircle2,
      };
    case "DC_BELUM":
      return {
        label: "DC BELUM KIRIM",
        badgeCls: "border-zinc-900 bg-zinc-800 text-white",
        accentBorder: "border-l-zinc-700",
        icon: Clock,
      };
    default:
      return {
        label: "INPUT AC/AM",
        badgeCls: "border-zinc-900 bg-zinc-600 text-white",
        accentBorder: "border-l-zinc-500",
        icon: Inbox,
      };
  }
}

function getNodeButtonColor(color: string | undefined, active: boolean): string {
  const tone = getWorkflowToneMeta(color);
  if (active) {
    return `${tone.solidPillClass} shadow-[2px_2px_0px_#18181B]`;
  }
  return tone.outlineButtonClass;
}

export function SpecialRequestsDetailView({
  items,
  workflowNodes,
  groupingChoices,
  savingRowIds,
  savedRowIds,
  rowErrors,
  kendalaDrafts,
  copiedId,
  copiedDescId,
  onCopyShipment,
  onCopyDescription,
  onSubmitRowUpdate,
  onKendalaChange,
  onFlushKendalaSave,
  onOpenPreviewProof,
  onOpenReplyWa,
  isFullMode = false,
  embedded = false,
}: SpecialRequestsDetailViewProps) {
  const [editingKendalaIds, setEditingKendalaIds] = useState<
    Record<number, boolean>
  >({});

  function toggleEditKendala(itemId: number, open: boolean) {
    setEditingKendalaIds((prev) => ({ ...prev, [itemId]: open }));
  }

  return (
    <div
      className={
        embedded
          ? "space-y-4"
          : `bg-slate-100/80 p-3 sm:p-4 lg:p-5 ${
              isFullMode ? "min-h-0 flex-1 overflow-y-auto" : ""
            }`
      }
    >
      <div className={embedded ? "space-y-4" : "mx-auto max-w-[1600px] space-y-4"}>
        {items.map((item, idx) => {
          const kind = getKindVisual(item.request_kind);
          const KindIcon = kind.icon;
          const updSrc = parseTicketUpdateSource(item.updated_by);
          const isBusy = Boolean(savingRowIds[item.id]);
          const isSaved = Boolean(savedRowIds[item.id]);
          const rowErr = rowErrors[item.id];
          const kendalaVal = kendalaDrafts[item.id] ?? item.kendala ?? "";
          const acReason = getAcReasonLabel(item);
          const acDesc = getAcCleanDescription(item);
          const isEditingKendala = Boolean(editingKendalaIds[item.id]);

          const actionNodes = getActiveNodesForKind(
            workflowNodes,
            item.request_kind
          );

          const matchedSelectedNode =
            actionNodes.find(
              (n) =>
                n.nextStatus.trim().toLowerCase() ===
                  item.status.trim().toLowerCase() ||
                n.actionLabel.trim().toLowerCase() ===
                  item.status.trim().toLowerCase()
            ) ?? null;

          const proofFileName = item.proof
            ? buildProofDownloadFilename(
                item.shipment,
                item.kode_toko,
                item.proof.driveFileName
              )
            : "";
          const proofProxyUrl = item.proof?.imageProxyUrl ?? null;
          const proofDownloadUrl = proofProxyUrl
            ? `${proofProxyUrl}${proofProxyUrl.includes("?") ? "&" : "?"}download=1&filename=${encodeURIComponent(proofFileName)}`
            : null;

          return (
            <article
              key={`${item.tanggal}-${item.id}`}
              className={`overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 bg-white shadow-sm ${kind.accentBorder}`}
            >
              {/* Header Kartu */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  {!embedded && (
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-200 px-1.5 font-mono text-xs font-extrabold text-slate-700">
                      #{idx + 1}
                    </span>
                  )}

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-black tracking-wide ${kind.badgeCls}`}
                  >
                    <KindIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{kind.label}</span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-extrabold ${getStatusMonitoringPillClasses(
                      item.status,
                      item.request_kind,
                      workflowNodes,
                      item.is_processed
                    )}`}
                  >
                    {item.is_processed ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {item.is_processed
                        ? item.status
                        : "Menunggu Proses PIC"}
                    </span>
                  </span>

                  {item.is_yesterday && (
                    <span className="inline-flex items-center rounded-md border border-amber-400 bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-950">
                      Kemarin ({item.tanggal})
                    </span>
                  )}

                  {onOpenReplyWa &&
                    (item.nama_ac?.trim() || item.nama_am?.trim()) && (
                      <button
                        type="button"
                        onClick={() => onOpenReplyWa(item)}
                        className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#107C41] px-2.5 py-0.5 text-[11px] font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#0B5A30] cursor-pointer"
                      >
                        <MessageSquareShare className="h-3 w-3" aria-hidden="true" />
                        <span>Balas WA AC/AM</span>
                      </button>
                    )}
                </div>

                {/* Shipment, Tipe, Jam, SLA, Fokus Data */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1">
                    <span className="font-mono text-xs font-black text-slate-900 sm:text-sm">
                      {item.shipment}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyShipment(item)}
                      aria-label={`Salin nomor shipment ${item.shipment}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                    >
                      {copiedId === item.id ? (
                        <Check
                          className="h-3.5 w-3.5 text-emerald-700"
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <Badge
                    variant={item.tipe === "DS" ? "info" : "neutral"}
                    className="px-2 py-0.5 text-[11px] font-extrabold"
                  >
                    {item.tipe}
                  </Badge>

                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 px-2 py-1 font-mono text-xs font-bold text-slate-700">
                    <Clock className="h-3 w-3 text-slate-500" aria-hidden="true" />
                    {formatJamColon(item.jam)}
                  </span>

                  {(() => {
                    const eff = getEffectiveSlaDisplay(item);
                    if (!eff.isDaySla && !item.sla) return null;
                    return (
                      <span
                        title={eff.tooltip || undefined}
                        className={`rounded-md border px-2 py-1 text-xs font-extrabold ${
                          eff.isDaySla
                            ? "border-red-900 bg-[#E31E24] text-white"
                            : "border-slate-300 bg-white text-slate-800"
                        }`}
                      >
                        {eff.isDaySla ? eff.label : `SLA ${eff.label}`}
                      </span>
                    );
                  })()}

                  <Link
                    href={`/fokus/?mode=${
                      item.nama_ac?.trim() ? "AC" : "TOKO"
                    }&kodeToko=${encodeURIComponent(
                      item.kode_toko ?? ""
                    )}&namaAc=${encodeURIComponent(
                      item.nama_ac ?? ""
                    )}&cabang=${encodeURIComponent(
                      item.cabang ?? ""
                    )}&tanggal=${encodeURIComponent(item.tanggal)}`}
                    prefetch={false}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-[#00529B] transition hover:border-[#00529B] hover:bg-blue-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Fokus Data</span>
                  </Link>
                </div>
              </div>

              {/* Body 2 Kolom */}
              <div className="grid grid-cols-1 gap-5 p-4 sm:p-5 lg:grid-cols-12">
                {/* KIRI: Info Lengkap + Alasan AC/AM + Deskripsi AC (Klik Salin) + Bukti */}
                <div className="space-y-4 lg:col-span-7">
                  {/* Metadata lengkap (termasuk AC/AM & PIC HO) */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                        <Store className="h-3.5 w-3.5 text-[#00529B]" aria-hidden="true" />
                        <span>Toko &amp; Cabang</span>
                      </p>
                      <p className="mt-1 font-mono text-sm font-black text-[#00529B]">
                        {item.kode_toko || "-"}
                      </p>
                      <p className="text-xs font-bold leading-snug text-slate-900">
                        {item.nama_toko || "-"}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                        <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{item.cabang || "-"}</span>
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                        <User className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Konsumen</span>
                      </p>
                      <p className="mt-1 text-sm font-extrabold leading-snug text-slate-900 break-words">
                        {item.nama_konsumen || "-"}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold text-slate-500">
                        Tanggal: <span className="font-mono text-slate-700">{item.tanggal}</span>
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                        <UserCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>AC / AM &amp; PIC HO</span>
                      </p>
                      <p className="mt-1 text-xs font-bold text-slate-900">
                        <span className="text-slate-400">AC:</span>{" "}
                        {item.nama_ac || "-"}
                      </p>
                      <p className="text-xs font-semibold text-slate-700">
                        <span className="text-slate-400">AM:</span>{" "}
                        {item.nama_am || "-"}
                      </p>
                      <span className="mt-1.5 inline-block rounded-md bg-slate-200/80 px-2 py-0.5 text-[11px] font-extrabold text-slate-800">
                        PIC: {item.pic || "Belum Dipetakan"}
                      </span>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Sumber &amp; Waktu</span>
                      </p>
                      <div className="mt-1">
                        {updSrc.kind !== "NONE" ? (
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-black ${
                              updSrc.kind === "AC" || updSrc.kind === "AM"
                                ? "border-blue-300 bg-blue-50 text-blue-900"
                                : updSrc.kind === "HO"
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                  : "border-slate-300 bg-white text-slate-800"
                            }`}
                          >
                            {updSrc.badgeLabel}: {updSrc.actorName}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </div>
                      <p className="mt-1.5 font-mono text-[11px] font-bold text-slate-600">
                        {formatTimeWib(item.updated_at)} WIB
                      </p>
                    </div>
                  </div>

                  {/* HERO: ALASAN & DESKRIPSI LANGSUNG DARI AC/AM (1-Klik Salin!) */}
                  <div className="rounded-xl border border-slate-200 bg-white shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/75 px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-slate-800">
                          <FileText
                            className="h-4 w-4 text-[#00529B]"
                            aria-hidden="true"
                          />
                          <span>Deskripsi / Kendala dari AC/AM</span>
                        </span>
                        {acReason && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#00529B]">
                            <Tag className="h-3 w-3" aria-hidden="true" />
                            <span>Alasan AC: {acReason}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {acDesc && (
                          <button
                            type="button"
                            onClick={() => onCopyDescription(item, acDesc)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                              copiedDescId === item.id
                                ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                                : "border-blue-300 bg-blue-50 text-[#00529B] hover:bg-blue-100"
                            }`}
                          >
                            {copiedDescId === item.id ? (
                              <>
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>Tersalin!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Salin Deskripsi</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            toggleEditKendala(item.id, !isEditingKendala)
                          }
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                            isEditingKendala
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>{isEditingKendala ? "Tutup Edit" : "Edit"}</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-4">
                      {!isEditingKendala ? (
                        acDesc ? (
                          <button
                            type="button"
                            onClick={() => onCopyDescription(item, acDesc)}
                            title="Klik untuk langsung menyalin deskripsi AC/AM"
                            className="w-full rounded-xl border border-transparent bg-slate-50/70 p-3 text-left transition hover:border-blue-200 hover:bg-blue-50/40 cursor-pointer"
                          >
                            <p className="whitespace-pre-wrap break-words text-[15px] font-medium leading-relaxed text-slate-900">
                              {acDesc}
                            </p>
                            <p className="mt-1.5 text-[10.5px] font-bold text-[#00529B]">
                              {copiedDescId === item.id
                                ? "✓ Teks berhasil disalin ke clipboard"
                                : "Klik teks di atas untuk langsung menyalin"}
                            </p>
                          </button>
                        ) : (
                          <p className="text-sm italic text-slate-400">
                            AC/AM tidak menuliskan deskripsi tambahan (hanya memilih alasan:{" "}
                            <strong>{acReason || "—"}</strong>).
                          </p>
                        )
                      ) : (
                        <div className="space-y-1.5">
                          <textarea
                            rows={3}
                            value={kendalaVal}
                            onChange={(e) =>
                              onKendalaChange(item, e.target.value)
                            }
                            onBlur={() => onFlushKendalaSave(item)}
                            placeholder="Edit catatan lengkap..."
                            aria-label={`Edit keterangan kendala ${item.shipment}`}
                            className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium leading-relaxed text-slate-900 focus:border-[#00529B] focus:outline-none focus:ring-2 focus:ring-[#00529B]/20"
                          />
                          <p className="text-[11px] font-semibold text-slate-500">
                            Perubahan catatan tersimpan otomatis ke Monitoring.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bukti Foto / Otorisasi Digital */}
                  {item.proof &&
                  (item.proof.hasImage || item.proof.approvedWithoutImage) ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="mb-2.5 text-[11px] font-black uppercase tracking-wide text-slate-500">
                        Bukti Lampiran &amp; Otorisasi AC/AM
                      </p>

                      <div className="flex flex-wrap items-center gap-3.5">
                        {item.proof.hasImage && proofProxyUrl && (
                          <>
                            <div
                              draggable
                              onDragStart={(e) =>
                                startProofImageDrag(
                                  e,
                                  proofProxyUrl,
                                  proofFileName
                                )
                              }
                              onClick={() => onOpenPreviewProof(item)}
                              title="Klik perbesar • Seret foto ke Desktop / WhatsApp"
                              className="group relative h-24 w-24 shrink-0 cursor-grab overflow-hidden rounded-xl border-2 border-slate-300 bg-white shadow-2xs transition hover:border-[#00529B] active:cursor-grabbing"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={proofProxyUrl}
                                alt={`Bukti ${item.shipment}`}
                                className="h-full w-full object-cover"
                                draggable={false}
                              />
                              <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/70 py-1 text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100">
                                <Expand className="h-3 w-3" aria-hidden="true" />
                                <span>Perbesar</span>
                              </span>
                            </div>

                            <div className="min-w-0 flex-1 space-y-2">
                              <p className="truncate font-mono text-xs font-bold text-slate-800">
                                {item.proof.driveFileName || proofFileName}
                              </p>
                              <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                <GripHorizontal
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>
                                  Seret (Drag) foto ke Desktop/aplikasi lain atau unduh cepat.
                                </span>
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenPreviewProof(item)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
                                >
                                  <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Lihat Besar</span>
                                </button>
                                {proofDownloadUrl && (
                                  <a
                                    href={proofDownloadUrl}
                                    download={proofFileName}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#00529B] px-3 text-xs font-bold text-white hover:bg-blue-800"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Unduh Foto</span>
                                  </a>
                                )}
                                {item.proof.driveWebViewLink && (
                                  <a
                                    href={item.proof.driveWebViewLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Google Drive</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          </>
                        )}

                        {item.proof.approvedWithoutImage && (
                          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-900">
                            <ShieldCheck
                              className="h-5 w-5 shrink-0 text-emerald-700"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-xs font-extrabold">
                                Disetujui Digital Tanpa Lampiran Foto
                              </p>
                              <p className="text-[11px] font-medium text-emerald-800">
                                Oleh:{" "}
                                <strong>{item.proof.approvedBy || "AC / AM"}</strong>
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/40 px-4 py-2.5 text-xs font-medium text-slate-400">
                      Tidak ada lampiran bukti foto / otorisasi digital untuk pesanan ini.
                    </div>
                  )}
                </div>

                {/* KANAN: Panel Aksi Proses PIC (Flow Node), Status & Grouping HO */}
                <div className="lg:col-span-5">
                  <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/90 p-4">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                        <div>
                          <h3 className="text-xs font-black uppercase tracking-wide text-slate-900">
                            Proses &amp; Validasi PIC
                          </h3>
                          <p className="text-[11px] font-medium text-slate-500">
                            Otomatis tersimpan ke Monitoring.
                          </p>
                        </div>

                        <div className="shrink-0">
                          {isBusy ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-extrabold text-[#00529B]">
                              <Loader2
                                className="h-3 w-3 animate-spin"
                                aria-hidden="true"
                              />
                              <span>Menyimpan...</span>
                            </span>
                          ) : rowErr ? (
                            <button
                              type="button"
                              onClick={() =>
                                void onSubmitRowUpdate(item, {
                                  action: "INLINE_EDIT",
                                  kendala: kendalaVal,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-extrabold text-red-700 hover:bg-red-100"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>Ulangi</span>
                            </button>
                          ) : isSaved ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Tersimpan</span>
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* Aksi Proses PIC (Flow Node) */}
                      <div>
                        <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                          Aksi Proses PIC (1-Klik)
                        </p>
                        {actionNodes.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {actionNodes.map((node) => {
                              const isActiveNode =
                                matchedSelectedNode?.id === node.id;
                              return (
                                <button
                                  key={node.id}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void onSubmitRowUpdate(item, {
                                      nodeId: node.id,
                                    })
                                  }
                                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-xs font-extrabold transition disabled:opacity-60 cursor-pointer ${getNodeButtonColor(
                                    node.badgeTone,
                                    isActiveNode
                                  )}`}
                                >
                                  {isActiveNode && (
                                    <Check
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{node.actionLabel}</span>
                                </button>
                              );
                            })}
                            {item.is_processed && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void onSubmitRowUpdate(item, {
                                    action: "REOPEN",
                                  })
                                }
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Buka Ulang</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs italic text-slate-400">
                            Gunakan dropdown status di bawah untuk memproses pesanan ini.
                          </p>
                        )}
                      </div>

                      {/* Status Monitoring (khusus opsi untuk jenis pengajuan ini) */}
                      <div>
                        <label
                          htmlFor={`detail-status-${item.id}`}
                          className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wide text-slate-600"
                        >
                          Status Proses / Monitoring ({kind.label})
                        </label>
                        {(() => {
                          const curLower = item.status.trim().toLowerCase();
                          const selectVal =
                            !curLower || curLower === "belum"
                              ? "__BELUM__"
                              : matchedSelectedNode
                                ? `node:${matchedSelectedNode.id}`
                                : `custom:${item.status}`;
                          return (
                            <select
                              id={`detail-status-${item.id}`}
                              value={selectVal}
                              disabled={isBusy}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === "__BELUM__") {
                                  void onSubmitRowUpdate(item, {
                                    action: "INLINE_EDIT",
                                    status: "Belum",
                                  });
                                } else if (raw.startsWith("node:")) {
                                  void onSubmitRowUpdate(item, {
                                    nodeId: raw.slice("node:".length),
                                  });
                                } else if (raw.startsWith("custom:")) {
                                  void onSubmitRowUpdate(item, {
                                    action: "INLINE_EDIT",
                                    status: raw.slice("custom:".length),
                                  });
                                }
                              }}
                              className={`h-10 w-full rounded-xl border-2 px-3 text-xs font-black focus:outline-none ${getStatusMonitoringPillClasses(
                                item.status,
                                item.request_kind,
                                workflowNodes,
                                item.is_processed
                              )}`}
                            >
                              <option
                                value="__BELUM__"
                                className="bg-white font-semibold text-amber-900"
                              >
                                Belum (Belum Diproses PIC)
                              </option>
                              {selectVal.startsWith("custom:") && (
                                <option
                                  value={selectVal}
                                  className="bg-white text-slate-900"
                                >
                                  {item.status}
                                </option>
                              )}
                              {actionNodes.map((node) => (
                                <option
                                  key={node.id}
                                  value={`node:${node.id}`}
                                  className="bg-white font-semibold text-slate-900"
                                >
                                  {node.actionLabel}
                                </option>
                              ))}
                            </select>
                          );
                        })()}
                      </div>

                      {/* Grouping HO (Opsional untuk penyesuaian monitoring internal) */}
                      <div>
                        <label
                          htmlFor={`detail-grouping-${item.id}`}
                          className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wide text-slate-600"
                        >
                          Grouping Monitoring HO (Opsional)
                        </label>
                        <select
                          id={`detail-grouping-${item.id}`}
                          value={item.grouping ?? ""}
                          disabled={isBusy}
                          onChange={(e) => {
                            const gVal = e.target.value;
                            void onSubmitRowUpdate(item, {
                              action: "INLINE_EDIT",
                              grouping: gVal || undefined,
                              clearGrouping: !gVal,
                            });
                          }}
                          className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 focus:border-[#00529B] focus:outline-none"
                        >
                          <option value="">
                            {acReason
                              ? `— Mengikuti Alasan AC (${acReason}) —`
                              : "— Pilih Grouping HO —"}
                          </option>
                          {item.grouping &&
                            !groupingChoices.includes(item.grouping) && (
                              <option value={item.grouping}>
                                {item.grouping}
                              </option>
                            )}
                          {groupingChoices.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {rowErr && (
                      <p
                        role="alert"
                        className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
                      >
                        {rowErr}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
