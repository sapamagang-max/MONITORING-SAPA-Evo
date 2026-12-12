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
  PackageCheck,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  User,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  buildProofDownloadFilename,
  startProofImageDrag,
} from "@/components/pengajuan/proof-photo-cell";
import { formatJamColon } from "@/lib/utils";
import { parseTicketUpdateSource } from "@/lib/ticket-source";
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
  onCopyShipment: (item: SpecialRequestItem) => void;
  onSubmitRowUpdate: (
    item: SpecialRequestItem,
    payload: RowUpdatePayload
  ) => Promise<void>;
  onKendalaChange: (item: SpecialRequestItem, nextVal: string) => void;
  onFlushKendalaSave: (item: SpecialRequestItem) => void;
  onOpenPreviewProof: (item: SpecialRequestItem) => void;
  isFullMode?: boolean;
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
        softBg: "bg-red-50/40",
        icon: Ban,
      };
    case "TIDAK_BISA_POD":
      return {
        label: "TIDAK BISA POD",
        badgeCls: "border-amber-900 bg-amber-600 text-white",
        accentBorder: "border-l-amber-500",
        softBg: "bg-amber-50/40",
        icon: PackageCheck,
      };
    case "AKAN_DIKIRIM":
      return {
        label: "AKAN DIKIRIM",
        badgeCls: "border-sky-900 bg-[#00529B] text-white",
        accentBorder: "border-l-[#00529B]",
        softBg: "bg-sky-50/40",
        icon: Truck,
      };
    case "SELESAI_KIRIM":
      return {
        label: "SELESAI KIRIM",
        badgeCls: "border-emerald-900 bg-emerald-700 text-white",
        accentBorder: "border-l-emerald-600",
        softBg: "bg-emerald-50/40",
        icon: CheckCircle2,
      };
    case "DC_BELUM":
      return {
        label: "DC BELUM KIRIM",
        badgeCls: "border-zinc-900 bg-zinc-800 text-white",
        accentBorder: "border-l-zinc-700",
        softBg: "bg-zinc-50",
        icon: Clock,
      };
    default:
      return {
        label: "INPUT AC/AM",
        badgeCls: "border-zinc-900 bg-zinc-600 text-white",
        accentBorder: "border-l-zinc-500",
        softBg: "bg-zinc-50",
        icon: Inbox,
      };
  }
}

function getStatusPillCls(status: string, isProcessed: boolean): string {
  const s = status.trim().toLowerCase();
  if (s === "sudah batal" || s === "pembatalan selesai") {
    return "border-purple-800 bg-purple-700 text-white";
  }
  if (s === "pembatalan ditolak" || s === "pod ditolak") {
    return "border-red-800 bg-[#E31E24] text-white";
  }
  if (
    s === "sudah dikirim" ||
    s === "titik sudah disesuaikan" ||
    s === "status pesanan sudah selesai" ||
    (isProcessed && s === "selesai")
  ) {
    return "border-emerald-800 bg-emerald-700 text-white";
  }
  if (!isProcessed) {
    return "border-amber-600 bg-amber-100 text-amber-950";
  }
  return "border-blue-800 bg-blue-100 text-blue-900";
}

function getNodeButtonColor(color: string | undefined, active: boolean): string {
  if (active) {
    return "border-zinc-900 bg-emerald-700 text-white shadow-[2px_2px_0px_#18181B]";
  }
  switch ((color ?? "").toLowerCase()) {
    case "red":
    case "danger":
      return "border-red-300 bg-white text-red-800 hover:border-red-600 hover:bg-red-50";
    case "purple":
      return "border-purple-300 bg-white text-purple-900 hover:border-purple-600 hover:bg-purple-50";
    case "emerald":
    case "green":
      return "border-emerald-300 bg-white text-emerald-900 hover:border-emerald-600 hover:bg-emerald-50";
    case "amber":
    case "yellow":
      return "border-amber-300 bg-white text-amber-900 hover:border-amber-600 hover:bg-amber-50";
    default:
      return "border-slate-300 bg-white text-slate-800 hover:border-[#00529B] hover:bg-blue-50/70";
  }
}

export function SpecialRequestsDetailView({
  items,
  workflowNodes,
  statusDropdownChoices,
  groupingChoices,
  savingRowIds,
  savedRowIds,
  rowErrors,
  kendalaDrafts,
  copiedId,
  onCopyShipment,
  onSubmitRowUpdate,
  onKendalaChange,
  onFlushKendalaSave,
  onOpenPreviewProof,
  isFullMode = false,
}: SpecialRequestsDetailViewProps) {
  const [editingKendalaIds, setEditingKendalaIds] = useState<
    Record<number, boolean>
  >({});

  function toggleEditKendala(itemId: number, open: boolean) {
    setEditingKendalaIds((prev) => ({ ...prev, [itemId]: open }));
  }

  return (
    <div
      className={`bg-slate-100/80 p-3 sm:p-4 lg:p-5 ${
        isFullMode ? "min-h-0 flex-1 overflow-y-auto" : ""
      }`}
    >
      <div className="mx-auto max-w-[1600px] space-y-4">
        {items.map((item, idx) => {
          const kind = getKindVisual(item.request_kind);
          const KindIcon = kind.icon;
          const updSrc = parseTicketUpdateSource(item.updated_by);
          const isBusy = Boolean(savingRowIds[item.id]);
          const isSaved = Boolean(savedRowIds[item.id]);
          const rowErr = rowErrors[item.id];
          const kendalaVal = kendalaDrafts[item.id] ?? item.kendala ?? "";
          const isEditingKendala = Boolean(editingKendalaIds[item.id]);

          const nodeOptions = workflowNodes.filter(
            (n) =>
              n.isActive &&
              (n.triggerKey === item.request_kind || n.triggerKey === "LAINNYA")
          );
          const exactNodes = workflowNodes.filter(
            (n) => n.isActive && n.triggerKey === item.request_kind
          );
          const actionNodes = exactNodes.length > 0 ? exactNodes : nodeOptions;

          const matchedSelectedNode =
            actionNodes.find(
              (n) =>
                n.nextStatus.trim().toLowerCase() ===
                item.status.trim().toLowerCase()
            ) ?? null;

          const needsGroupingHighlight =
            !item.grouping?.trim() && !item.is_processed;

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
              className={`overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 bg-white shadow-sm transition-shadow hover:shadow-md ${kind.accentBorder}`}
            >
              {/* Header Kartu Profesional */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-200 px-1.5 font-mono text-xs font-extrabold text-slate-700">
                    #{idx + 1}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-black tracking-wide ${kind.badgeCls}`}
                  >
                    <KindIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{kind.label}</span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-extrabold ${getStatusPillCls(
                      item.status,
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
                        : "Menunggu Validasi PIC"}
                    </span>
                  </span>

                  {item.is_yesterday && (
                    <span className="inline-flex items-center rounded-md border border-amber-400 bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-950">
                      Kemarin ({item.tanggal})
                    </span>
                  )}
                </div>

                {/* Kanan Header: Shipment Copy, Tipe, Jam, SLA, Fokus Data */}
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

                  {item.sla && (
                    <span className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-extrabold text-slate-800">
                      SLA {item.sla}
                    </span>
                  )}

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

              {/* Body Utama 2 Kolom Proporsional */}
              <div className="grid grid-cols-1 gap-5 p-4 sm:p-5 lg:grid-cols-12">
                {/* KIRI (7 kolom): Info Pesanan + KETERANGAN/KENDALA Jelas + Bukti */}
                <div className="space-y-4 lg:col-span-7">
                  {/* Grid Metadata Profesional */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {/* Toko */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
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

                    {/* Konsumen */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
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

                    {/* AC / AM & PIC HO */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        <UserCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>Supervisi &amp; PIC</span>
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

                    {/* Update Terakhir */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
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

                  {/* HERO BOX: KETERANGAN / KENDALA (Terbaca Penuh & Jelas) */}
                  <div className="rounded-xl border border-slate-200 bg-white shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-slate-800">
                          <FileText
                            className="h-4 w-4 text-[#00529B]"
                            aria-hidden="true"
                          />
                          <span>Keterangan / Kendala</span>
                        </span>
                        {item.ac_sub_category && (
                          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#00529B]">
                            Alasan AC: {item.ac_sub_category}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          toggleEditKendala(item.id, !isEditingKendala)
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                          isEditingKendala
                            ? "border-[#00529B] bg-[#00529B] text-white"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {isEditingKendala ? "Selesai Edit" : "Edit Catatan"}
                        </span>
                      </button>
                    </div>

                    <div className="p-4">
                      {!isEditingKendala ? (
                        kendalaVal.trim() ? (
                          <p className="whitespace-pre-wrap break-words text-[15px] font-medium leading-relaxed text-slate-900">
                            {kendalaVal}
                          </p>
                        ) : (
                          <p className="text-sm italic text-slate-400">
                            Belum ada catatan keterangan / kendala tertulis.
                            Klik &ldquo;Edit Catatan&rdquo; untuk menambahkan.
                          </p>
                        )
                      ) : (
                        <div className="space-y-1.5">
                          <textarea
                            rows={4}
                            value={kendalaVal}
                            onChange={(e) =>
                              onKendalaChange(item, e.target.value)
                            }
                            onBlur={() => onFlushKendalaSave(item)}
                            placeholder="Tulis atau perbarui keterangan / kendala secara lengkap..."
                            aria-label={`Edit keterangan kendala ${item.shipment}`}
                            className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium leading-relaxed text-slate-900 focus:border-[#00529B] focus:outline-none focus:ring-2 focus:ring-[#00529B]/20"
                          />
                          <p className="text-[11px] font-semibold text-slate-500">
                            Perubahan catatan tersimpan otomatis (auto-save) ke database Monitoring.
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
                              title="Klik untuk perbesar • Seret foto ke Desktop / WhatsApp"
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
                                  Foto bisa langsung di-Drag ke Desktop / aplikasi lain atau diunduh cepat.
                                </span>
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenPreviewProof(item)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                                >
                                  <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Lihat Besar</span>
                                </button>
                                {proofDownloadUrl && (
                                  <a
                                    href={proofDownloadUrl}
                                    download={proofFileName}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#00529B] px-3 text-xs font-bold text-white transition hover:bg-blue-800"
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
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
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
                                Disetujui Secara Digital Tanpa Lampiran Foto
                              </p>
                              <p className="text-[11px] font-medium text-emerald-800">
                                Otorisasi oleh:{" "}
                                <strong>
                                  {item.proof.approvedBy || "AC / AM"}
                                </strong>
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

                {/* KANAN (5 kolom): Panel Validasi & Aksi Proses PIC (Auto-Save) */}
                <div className="lg:col-span-5">
                  <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/90 p-4">
                    <div className="space-y-4">
                      {/* Header Panel Aksi + Live Sync State */}
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                        <div>
                          <h3 className="text-xs font-black uppercase tracking-wide text-slate-900">
                            Panel Validasi &amp; Proses PIC
                          </h3>
                          <p className="text-[11px] font-medium text-slate-500">
                            Semua perubahan langsung tersimpan otomatis.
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
                              <span>Gagal • Ulangi</span>
                            </button>
                          ) : isSaved ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Tersimpan</span>
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* 1. Aksi Cepat Flow Node (Tombol 1-Klik) */}
                      <div>
                        <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                          1. Aksi Proses PIC (1-Klik)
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
                                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-xs font-extrabold transition disabled:opacity-60 ${getNodeButtonColor(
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
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Buka Ulang</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs italic text-slate-400">
                            Belum ada tombol aksi otomatis untuk jenis ini. Gunakan dropdown status di bawah.
                          </p>
                        )}
                      </div>

                      {/* 2. Dropdown Status Monitoring */}
                      <div>
                        <label
                          htmlFor={`detail-status-${item.id}`}
                          className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wide text-slate-600"
                        >
                          2. Status Monitoring
                        </label>
                        <select
                          id={`detail-status-${item.id}`}
                          value={item.status}
                          disabled={isBusy}
                          onChange={(e) =>
                            void onSubmitRowUpdate(item, {
                              action: "INLINE_EDIT",
                              status: e.target.value,
                            })
                          }
                          className={`h-10 w-full rounded-xl border-2 px-3 text-xs font-black focus:outline-none ${getStatusPillCls(
                            item.status,
                            item.is_processed
                          )}`}
                        >
                          {!statusDropdownChoices.includes(item.status) && (
                            <option
                              value={item.status}
                              className="bg-white text-slate-900"
                            >
                              {item.status}
                            </option>
                          )}
                          {statusDropdownChoices.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white font-semibold text-slate-900"
                            >
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* 3. Dropdown Grouping / Alasan */}
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label
                            htmlFor={`detail-grouping-${item.id}`}
                            className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600"
                          >
                            3. Grouping / Alasan
                          </label>
                          {needsGroupingHighlight && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                              Perlu Diisi
                            </span>
                          )}
                        </div>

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
                          className={`h-10 w-full rounded-xl border px-3 text-xs font-bold focus:border-[#00529B] focus:outline-none ${
                            needsGroupingHighlight
                              ? "border-amber-500 bg-amber-50 text-amber-950"
                              : "border-slate-300 bg-white text-slate-900"
                          }`}
                        >
                          <option value="">— Pilih Grouping / Alasan —</option>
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

                        {/* Shortcut 1-klik terapkan Pilihan AC ke Grouping */}
                        {item.ac_sub_category &&
                          item.grouping?.trim().toLowerCase() !==
                            item.ac_sub_category.trim().toLowerCase() && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void onSubmitRowUpdate(item, {
                                  action: "INLINE_EDIT",
                                  grouping: item.ac_sub_category ?? undefined,
                                })
                              }
                              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#00529B] transition hover:bg-blue-100 disabled:opacity-60"
                            >
                              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>
                                Gunakan Pilihan AC: &ldquo;{item.ac_sub_category}&rdquo;
                              </span>
                            </button>
                          )}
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
