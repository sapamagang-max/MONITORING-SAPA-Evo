"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  GripVertical,
  Loader2,
  MessageCircle,
  Pencil,
  RotateCcw,
} from "lucide-react";
import {
  columnIndexToLetter,
  getHoColumnWidth,
  HO_SHEET_COLUMN_MAP,
  type HoSheetColumnId,
  type HoSheetLayoutPrefs,
} from "@/lib/monitoring-sheet-layout";
import {
  parseKendalaTag,
  parseTicketUpdateSource,
} from "@/lib/ticket-source";
import { getEffectiveSlaDisplay, isDaySlaLabel } from "@/lib/day-sla";
import { formatJamRange } from "@/lib/utils";
import type {
  GroupedDropdownOptions,
  MonitoringTicket,
} from "@/types/database";

export interface HoInlineTicketDraft {
  status: string;
  grouping: string;
  kendala: string;
  kondisi_motor: string;
  jumlah_personil: string;
  status_konfirmasi_toko: string;
  input_pusat_bantuan: string;
  kategori_pusat_bantuan: string;
  input_admin_tools: string;
  gli: boolean;
}

interface ActiveCellState {
  ticketId: number;
  colId: HoSheetColumnId;
  rowNumber: number;
  colLetter: string;
}

interface MonitoringSpreadsheetProps {
  tickets: MonitoringTicket[];
  dropdowns: GroupedDropdownOptions;
  layoutPrefs: HoSheetLayoutPrefs;
  referenceToday: string;
  sortBy: string;
  sortDir: "asc" | "desc";
  isFullMode?: boolean;
  onSortChange: (colId: HoSheetColumnId) => void;
  onChangeLayoutPrefs: (
    updater: (prev: HoSheetLayoutPrefs) => HoSheetLayoutPrefs
  ) => void;
  onSaveInlineTicket: (
    ticket: MonitoringTicket,
    draft: HoInlineTicketDraft
  ) => Promise<void>;
  onOpenDrawer: (ticket: MonitoringTicket) => void;
  onOpenWaChat: (ticket: MonitoringTicket) => void;
}

const ROW_NUM_COL_WIDTH = 46;

function ticketToDraft(t: MonitoringTicket): HoInlineTicketDraft {
  return {
    status: t.status || "Belum",
    grouping: t.grouping ?? "",
    kendala: t.kendala ?? "",
    kondisi_motor: t.kondisi_motor ?? "",
    jumlah_personil:
      typeof t.jumlah_personil === "number" ? String(t.jumlah_personil) : "",
    status_konfirmasi_toko: t.status_konfirmasi_toko ?? "",
    input_pusat_bantuan: t.input_pusat_bantuan ?? "",
    kategori_pusat_bantuan: t.kategori_pusat_bantuan ?? "",
    input_admin_tools: t.input_admin_tools ?? "",
    gli: Boolean(t.gli),
  };
}

function getStatusPillClass(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "sudah batal" || s === "pembatalan selesai")
    return "bg-purple-700 text-white border-purple-900";
  if (s === "pembatalan ditolak" || s === "pod ditolak")
    return "bg-[#E31E24] text-white border-red-900";
  if (
    s === "sudah dikirim" ||
    s === "titik sudah disesuaikan" ||
    s === "status pesanan sudah selesai"
  )
    return "bg-emerald-700 text-white border-emerald-900";
  if (s === "selesai" || s === "done" || s === "closed")
    return "bg-emerald-600 text-white border-emerald-800";
  if (s === "belum")
    return "bg-red-100 text-red-900 border-red-300";
  if (s.includes("eskalasi"))
    return "bg-amber-200 text-amber-950 border-amber-500";
  if (s.includes("proses") || s.includes("menunggu"))
    return "bg-blue-100 text-blue-900 border-blue-300";
  return "bg-zinc-100 text-zinc-800 border-zinc-300";
}

function getSlaBadgeClass(sla: string | null): string {
  if (!sla) return "bg-zinc-100 text-zinc-500";
  if (isDaySlaLabel(sla) || sla.startsWith("7.")) {
    return "bg-[#E31E24] text-white font-black";
  }
  if (sla.startsWith("6.")) return "bg-orange-200 text-orange-950 font-extrabold";
  if (sla.startsWith("5.") || sla.startsWith("4."))
    return "bg-amber-100 text-amber-950 font-bold";
  return "bg-blue-50 text-[#00529B] font-bold";
}

export function MonitoringSpreadsheet({
  tickets,
  dropdowns,
  layoutPrefs,
  referenceToday,
  sortBy,
  sortDir,
  isFullMode = false,
  onSortChange,
  onChangeLayoutPrefs,
  onSaveInlineTicket,
  onOpenDrawer,
  onOpenWaChat,
}: MonitoringSpreadsheetProps) {
  const [drafts, setDrafts] = useState<Record<number, HoInlineTicketDraft>>({});
  const [savingIds, setSavingIds] = useState<Record<number, boolean>>({});
  const [savedIds, setSavedIds] = useState<Record<number, boolean>>({});
  const [errorIds, setErrorIds] = useState<Record<number, string>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const latestDraftsRef = useRef<Record<number, HoInlineTicketDraft>>({});
  const debounceTimersRef = useRef<Record<number, number>>({});
  const savedFadeTimersRef = useRef<Record<number, number>>({});

  useEffect(() => {
    const debounceMap = debounceTimersRef.current;
    const savedFadeMap = savedFadeTimersRef.current;
    return () => {
      Object.values(debounceMap).forEach((timerId) => window.clearTimeout(timerId));
      Object.values(savedFadeMap).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  const [activeCell, setActiveCell] = useState<ActiveCellState | null>(null);
  const [draggingCol, setDraggingCol] = useState<HoSheetColumnId | null>(null);
  const [dragOverCol, setDragOverCol] = useState<HoSheetColumnId | null>(null);
  const [resizingCol, setResizingCol] = useState<HoSheetColumnId | null>(null);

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

  const visibleColumns = useMemo(() => {
    const hiddenSet = new Set(layoutPrefs.hidden);
    const cols = layoutPrefs.order.filter((id) => !hiddenSet.has(id));
    return cols.length > 0
      ? cols
      : (["kode_toko", "shipment", "status", "aksi"] as HoSheetColumnId[]);
  }, [layoutPrefs.order, layoutPrefs.hidden]);

  const stickyOffsets = useMemo(() => {
    const offsets: Partial<Record<HoSheetColumnId, number>> = {};
    let left = ROW_NUM_COL_WIDTH;
    const maxFreeze = Math.min(
      layoutPrefs.freezeCount,
      Math.max(0, visibleColumns.length - 1)
    );
    for (let i = 0; i < maxFreeze; i++) {
      const colId = visibleColumns[i];
      offsets[colId] = left;
      left += getHoColumnWidth(colId, layoutPrefs);
    }
    return offsets;
  }, [visibleColumns, layoutPrefs]);

  const lastFrozenColId = useMemo(() => {
    const maxFreeze = Math.min(
      layoutPrefs.freezeCount,
      Math.max(0, visibleColumns.length - 1)
    );
    return maxFreeze > 0 ? visibleColumns[maxFreeze - 1] : null;
  }, [visibleColumns, layoutPrefs.freezeCount]);

  const totalTableWidth = useMemo(() => {
    return (
      ROW_NUM_COL_WIDTH +
      visibleColumns.reduce(
        (sum, colId) => sum + getHoColumnWidth(colId, layoutPrefs),
        0
      )
    );
  }, [visibleColumns, layoutPrefs]);

  function getRowDraft(t: MonitoringTicket): HoInlineTicketDraft {
    return drafts[t.id] ?? ticketToDraft(t);
  }

  async function persistRow(t: MonitoringTicket, draftToSave: HoInlineTicketDraft) {
    setSavingIds((prev) => ({ ...prev, [t.id]: true }));
    setErrorIds((prev) => {
      if (!prev[t.id]) return prev;
      const next = { ...prev };
      delete next[t.id];
      return next;
    });
    try {
      await onSaveInlineTicket(t, draftToSave);
      if (latestDraftsRef.current[t.id] === draftToSave) {
        delete latestDraftsRef.current[t.id];
        setDrafts((prev) => {
          if (!prev[t.id]) return prev;
          const next = { ...prev };
          delete next[t.id];
          return next;
        });
      }
      setSavedIds((prev) => ({ ...prev, [t.id]: true }));
      if (savedFadeTimersRef.current[t.id]) {
        window.clearTimeout(savedFadeTimersRef.current[t.id]);
      }
      savedFadeTimersRef.current[t.id] = window.setTimeout(() => {
        setSavedIds((prev) => {
          if (!prev[t.id]) return prev;
          const next = { ...prev };
          delete next[t.id];
          return next;
        });
      }, 2400);
    } catch (err) {
      setErrorIds((prev) => ({
        ...prev,
        [t.id]: err instanceof Error ? err.message : "Gagal auto-save",
      }));
    } finally {
      setSavingIds((prev) => ({ ...prev, [t.id]: false }));
    }
  }

  function updateRowAutoSave(
    t: MonitoringTicket,
    patch: Partial<HoInlineTicketDraft>,
    mode: "instant" | "debounced" = "instant"
  ) {
    const base = latestDraftsRef.current[t.id] ?? drafts[t.id] ?? ticketToDraft(t);
    const nextDraft: HoInlineTicketDraft = { ...base, ...patch };
    latestDraftsRef.current[t.id] = nextDraft;

    setDrafts((prev) => ({ ...prev, [t.id]: nextDraft }));
    setSavedIds((prev) => {
      if (!prev[t.id]) return prev;
      const next = { ...prev };
      delete next[t.id];
      return next;
    });

    if (debounceTimersRef.current[t.id]) {
      window.clearTimeout(debounceTimersRef.current[t.id]);
      delete debounceTimersRef.current[t.id];
    }

    if (mode === "instant") {
      void persistRow(t, nextDraft);
    } else {
      debounceTimersRef.current[t.id] = window.setTimeout(() => {
        delete debounceTimersRef.current[t.id];
        const latest = latestDraftsRef.current[t.id];
        if (latest) {
          void persistRow(t, latest);
        }
      }, 650);
    }
  }

  function flushRowAutoSave(t: MonitoringTicket) {
    if (debounceTimersRef.current[t.id]) {
      window.clearTimeout(debounceTimersRef.current[t.id]);
      delete debounceTimersRef.current[t.id];
    }
    const pending = latestDraftsRef.current[t.id];
    if (pending) {
      void persistRow(t, pending);
    }
  }

  const errorEntries = useMemo(
    () =>
      tickets
        .filter((t) => Boolean(errorIds[t.id]))
        .map((t) => ({ ticket: t, message: errorIds[t.id] })),
    [tickets, errorIds]
  );

  function startColumnResize(
    e: React.PointerEvent<HTMLDivElement>,
    colId: HoSheetColumnId
  ) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = getHoColumnWidth(colId, layoutPrefs);
    const colDef = HO_SHEET_COLUMN_MAP[colId];
    setResizingCol(colId);

    const onMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientX - startX;
      const nextWidth = Math.max(
        colDef.minWidth,
        Math.min(colDef.maxWidth, Math.round(startWidth + delta))
      );
      onChangeLayoutPrefs((prev) => ({
        ...prev,
        widths: { ...prev.widths, [colId]: nextWidth },
      }));
    };

    const onUp = () => {
      setResizingCol(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function resetColumnWidth(colId: HoSheetColumnId) {
    onChangeLayoutPrefs((prev) => {
      const nextWidths = { ...prev.widths };
      delete nextWidths[colId];
      return { ...prev, widths: nextWidths };
    });
  }

  function handleDropColumn(targetColId: HoSheetColumnId) {
    if (!draggingCol || draggingCol === targetColId) {
      setDraggingCol(null);
      setDragOverCol(null);
      return;
    }
    onChangeLayoutPrefs((prev) => {
      const nextOrder = [...prev.order];
      const fromIdx = nextOrder.indexOf(draggingCol);
      const toIdx = nextOrder.indexOf(targetColId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      nextOrder.splice(fromIdx, 1);
      nextOrder.splice(toIdx, 0, draggingCol);
      return { ...prev, order: nextOrder };
    });
    setDraggingCol(null);
    setDragOverCol(null);
  }

  function copyShipment(t: MonitoringTicket) {
    navigator.clipboard?.writeText(t.shipment).catch(() => {});
    setCopiedId(t.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === t.id ? null : cur));
    }, 1200);
  }

  const activeTicket = activeCell
    ? tickets.find((t) => t.id === activeCell.ticketId) ?? null
    : null;

  const formulaBarValue = useMemo(() => {
    if (!activeCell || !activeTicket) return "";
    const d = drafts[activeTicket.id] ?? ticketToDraft(activeTicket);
    switch (activeCell.colId) {
      case "tanggal":
        return activeTicket.tanggal;
      case "kode_toko":
        return activeTicket.kode_toko ?? "";
      case "nama_toko":
        return activeTicket.nama_toko ?? "";
      case "shipment":
        return activeTicket.shipment;
      case "nama_konsumen":
        return activeTicket.nama_konsumen ?? "";
      case "cabang":
        return activeTicket.cabang ?? "";
      case "region":
        return activeTicket.region ?? "";
      case "tipe":
        return activeTicket.tipe;
      case "jam":
        return formatJamRange(
          activeTicket.first_jam,
          activeTicket.last_jam,
          activeTicket.jam
        );
      case "sla":
        return activeTicket.sla ?? "";
      case "nama_ac":
        return activeTicket.nama_ac ?? "";
      case "nama_am":
        return activeTicket.nama_am ?? "";
      case "pic":
        return activeTicket.pic ?? "";
      case "status":
        return d.status;
      case "grouping":
        return d.grouping;
      case "kendala":
        return d.kendala;
      case "kondisi_motor":
        return d.kondisi_motor;
      case "jumlah_personil":
        return d.jumlah_personil;
      case "status_konfirmasi_toko":
        return d.status_konfirmasi_toko;
      case "input_pusat_bantuan":
        return d.input_pusat_bantuan;
      case "kategori_pusat_bantuan":
        return d.kategori_pusat_bantuan;
      case "input_admin_tools":
        return d.input_admin_tools;
      case "gli":
        return d.gli ? "GLI Aktif" : "Tidak";
      case "status_order_pusat":
        return activeTicket.status_order_pusat ?? "";
      case "ship_date":
        return activeTicket.ship_date ?? "";
      case "order_type":
        return activeTicket.order_type ?? "";
      case "updated_by":
        return activeTicket.updated_by ?? "";
      default:
        return "";
    }
  }, [activeCell, activeTicket, drafts]);

  const cellPadding =
    layoutPrefs.density === "compact"
      ? "px-2 py-1 text-[11.5px]"
      : layoutPrefs.density === "comfortable"
        ? "px-3 py-2.5 text-[13px]"
        : "px-2.5 py-1.5 text-[12px]";

  const textWrap = layoutPrefs.wrapText
    ? "whitespace-normal break-words"
    : "whitespace-nowrap truncate";

  const inlineSelectClass =
    "h-7 w-full rounded border border-zinc-300 bg-white px-1.5 text-[11.5px] font-semibold text-zinc-900 focus:border-[#00529B] focus:outline-none";

  function renderCell(
    colId: HoSheetColumnId,
    t: MonitoringTicket,
    draft: HoInlineTicketDraft,
    rowNumber: number,
    isDirty: boolean,
    isSaving: boolean,
    isSaved: boolean
  ) {
    const isYesterday = Boolean(t.tanggal && t.tanggal < referenceToday);
    const updSrc = parseTicketUpdateSource(t.updated_by);
    const kndTag = parseKendalaTag(draft.kendala);

    switch (colId) {
      case "tanggal":
        return (
          <div className={`${cellPadding} text-center font-mono font-bold text-zinc-700`}>
            <span>{t.tanggal}</span>
            {isYesterday && (
              <span className="ml-1 inline-block rounded border border-amber-500 bg-amber-100 px-1 py-0 text-[9px] font-black text-amber-950">
                Kemarin
              </span>
            )}
          </div>
        );

      case "kode_toko":
        return (
          <div className={cellPadding}>
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-mono font-black text-[#00529B]">
                {t.kode_toko || "-"}
              </span>
              {isYesterday && (
                <span
                  title={`Data tanggal ${t.tanggal}`}
                  className="inline-flex items-center rounded border border-amber-500 bg-amber-100 px-1 py-0 text-[9px] font-black text-amber-950"
                >
                  Kemarin
                </span>
              )}
            </div>
            {updSrc.kind !== "NONE" && layoutPrefs.density !== "compact" && (
              <span
                className={`mt-0.5 inline-block rounded px-1 py-0 text-[9px] font-black ${
                  updSrc.kind === "AC" || updSrc.kind === "AM"
                    ? "bg-blue-100 text-blue-900"
                    : updSrc.kind === "TOKO"
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-zinc-100 text-zinc-700"
                }`}
              >
                {updSrc.badgeLabel}
              </span>
            )}
          </div>
        );

      case "nama_toko":
        return (
          <div
            className={`${cellPadding} font-semibold text-zinc-900 ${textWrap}`}
            title={t.nama_toko ?? undefined}
          >
            {t.nama_toko || "-"}
          </div>
        );

      case "shipment":
        return (
          <div className={`${cellPadding} flex items-center justify-between gap-1`}>
            <span
              className={`min-w-0 font-mono font-bold text-zinc-900 ${textWrap}`}
              title={t.shipment}
            >
              {t.shipment}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                copyShipment(t);
              }}
              aria-label={`Salin ${t.shipment}`}
              title="Salin No. Shipment"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-zinc-400 hover:bg-zinc-200 hover:text-zinc-900"
            >
              {copiedId === t.id ? (
                <Check className="h-3 w-3 text-emerald-700" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          </div>
        );

      case "nama_konsumen":
        return (
          <div
            className={`${cellPadding} font-medium text-zinc-800 ${textWrap}`}
            title={t.nama_konsumen ?? undefined}
          >
            {t.nama_konsumen || "-"}
          </div>
        );

      case "cabang":
        return (
          <div
            className={`${cellPadding} font-bold text-zinc-800 ${textWrap}`}
            title={t.cabang ?? undefined}
          >
            {t.cabang || "-"}
          </div>
        );

      case "region":
        return (
          <div
            className={`${cellPadding} font-semibold text-zinc-700 ${textWrap}`}
          >
            {t.region || "-"}
          </div>
        );

      case "tipe":
        return (
          <div className={`${cellPadding} text-center`}>
            <span
              className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-black ${
                t.tipe === "DS"
                  ? "bg-blue-100 text-[#00529B]"
                  : "bg-red-100 text-[#B91C1C]"
              }`}
            >
              {t.tipe}
            </span>
          </div>
        );

      case "jam":
        return (
          <div className={`${cellPadding} text-center font-mono font-bold text-zinc-700`}>
            {formatJamRange(t.first_jam, t.last_jam, t.jam)}
          </div>
        );

      case "sla": {
        const eff = getEffectiveSlaDisplay(t);
        return (
          <div className={cellPadding}>
            <span
              title={eff.tooltip || undefined}
              className={`inline-block rounded px-1.5 py-0.5 text-[10.5px] whitespace-nowrap ${getSlaBadgeClass(eff.isDaySla ? eff.label : t.sla)}`}
            >
              {eff.label}
            </span>
          </div>
        );
      }

      case "nama_ac":
        return (
          <div
            className={`${cellPadding} font-semibold text-zinc-800 ${textWrap}`}
            title={t.nama_ac ?? undefined}
          >
            {t.nama_ac || "-"}
          </div>
        );

      case "nama_am":
        return (
          <div
            className={`${cellPadding} font-medium text-zinc-700 ${textWrap}`}
            title={t.nama_am ?? undefined}
          >
            {t.nama_am || "-"}
          </div>
        );

      case "pic":
        return (
          <div className={`${cellPadding} font-bold text-zinc-900 ${textWrap}`}>
            {t.pic || (
              <span className="text-[10.5px] italic text-amber-700">
                Belum Dipetakan
              </span>
            )}
          </div>
        );

      case "status":
        return (
          <div className="p-1">
            <select
              value={draft.status}
              onChange={(e) =>
                updateRowAutoSave(t, { status: e.target.value }, "instant")
              }
              aria-label={`Status ${t.shipment}`}
              className={`h-7 w-full rounded-full border px-2 text-[11px] font-black focus:outline-none ${getStatusPillClass(draft.status)}`}
            >
              {!statusChoices.includes(draft.status) && (
                <option value={draft.status}>{draft.status}</option>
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
            {t.auto_resolved_missing_pull &&
              !t.updated_by &&
              draft.status === "Sudah Dikirim" && (
                <p
                  title={`Pesanan tidak muncul lagi di tarikan ${t.latest_pull_jam ?? "terbaru"} sehingga otomatis ditandai Sudah Dikirim. Tetap bisa diubah manual kapan saja.`}
                  className="mt-0.5 truncate px-1 text-[9.5px] font-bold text-emerald-700"
                >
                  Auto • Hilang di {t.latest_pull_jam?.replace(/\./g, ":") ?? "tarikan baru"}
                </p>
              )}
          </div>
        );

      case "grouping": {
        const opts = dropdowns.grouping ?? [];
        return (
          <div className="p-1">
            <select
              value={draft.grouping}
              onChange={(e) =>
                updateRowAutoSave(t, { grouping: e.target.value }, "instant")
              }
              aria-label={`Grouping ${t.shipment}`}
              className={inlineSelectClass}
            >
              <option value="">— Pilih Grouping —</option>
              {draft.grouping && !opts.includes(draft.grouping) && (
                <option value={draft.grouping}>{draft.grouping}</option>
              )}
              {opts.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        );
      }

      case "kendala":
        return (
          <div className="flex items-center gap-1 p-1">
            {kndTag.tag && (
              <span
                className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-black ${
                  kndTag.tag === "REQ BATAL"
                    ? "bg-[#E31E24] text-white"
                    : kndTag.tag === "TIDAK BISA POD"
                      ? "bg-amber-600 text-white"
                      : "bg-emerald-700 text-white"
                }`}
              >
                {kndTag.tag}
              </span>
            )}
            <input
              type="text"
              data-ho-kendala-row={rowNumber}
              value={draft.kendala}
              onChange={(e) =>
                updateRowAutoSave(t, { kendala: e.target.value }, "debounced")
              }
              onBlur={() => flushRowAutoSave(t)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  flushRowAutoSave(t);
                } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  const target =
                    e.key === "ArrowDown" ? rowNumber + 1 : rowNumber - 1;
                  const nextEl = document.querySelector<HTMLInputElement>(
                    `input[data-ho-kendala-row="${target}"]`
                  );
                  if (nextEl) {
                    e.preventDefault();
                    nextEl.focus();
                  }
                }
              }}
              placeholder="Ketik kendala..."
              aria-label={`Kendala ${t.shipment}`}
              className="h-7 min-w-0 flex-1 bg-transparent px-1.5 text-[12px] font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            />
          </div>
        );

      case "kondisi_motor": {
        const opts = dropdowns.kondisi_motor ?? [];
        return (
          <div className="p-1">
            <select
              value={draft.kondisi_motor}
              onChange={(e) =>
                updateRowAutoSave(
                  t,
                  { kondisi_motor: e.target.value },
                  "instant"
                )
              }
              aria-label={`Kondisi Motor ${t.shipment}`}
              className={inlineSelectClass}
            >
              <option value="">— Motor —</option>
              {draft.kondisi_motor && !opts.includes(draft.kondisi_motor) && (
                <option value={draft.kondisi_motor}>
                  {draft.kondisi_motor}
                </option>
              )}
              {opts.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        );
      }

      case "jumlah_personil":
        return (
          <div className="p-1">
            <input
              type="text"
              inputMode="numeric"
              value={draft.jumlah_personil}
              onChange={(e) =>
                updateRowAutoSave(
                  t,
                  {
                    jumlah_personil: e.target.value
                      .replace(/\D/g, "")
                      .slice(0, 3),
                  },
                  "debounced"
                )
              }
              onBlur={() => flushRowAutoSave(t)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  flushRowAutoSave(t);
                }
              }}
              aria-label={`Jumlah Personil ${t.shipment}`}
              placeholder="0"
              className="h-7 w-full rounded border border-zinc-300 bg-white px-1.5 text-center font-mono text-xs font-bold text-zinc-900 focus:border-[#00529B] focus:outline-none"
            />
          </div>
        );

      case "status_konfirmasi_toko": {
        const opts = dropdowns.status_konfirmasi ?? [];
        return (
          <div className="p-1">
            <select
              value={draft.status_konfirmasi_toko}
              onChange={(e) =>
                updateRowAutoSave(
                  t,
                  { status_konfirmasi_toko: e.target.value },
                  "instant"
                )
              }
              aria-label={`Konfirmasi Toko ${t.shipment}`}
              className={inlineSelectClass}
            >
              <option value="">— Konfirmasi —</option>
              {draft.status_konfirmasi_toko &&
                !opts.includes(draft.status_konfirmasi_toko) && (
                  <option value={draft.status_konfirmasi_toko}>
                    {draft.status_konfirmasi_toko}
                  </option>
                )}
              {opts.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        );
      }

      case "input_pusat_bantuan": {
        const opts = dropdowns.input_pusat_bantuan ?? [];
        return (
          <div className="p-1">
            <select
              value={draft.input_pusat_bantuan}
              onChange={(e) =>
                updateRowAutoSave(
                  t,
                  { input_pusat_bantuan: e.target.value },
                  "instant"
                )
              }
              aria-label={`Input Pusat Bantuan ${t.shipment}`}
              className={inlineSelectClass}
            >
              <option value="">— Pusat Bantuan —</option>
              {draft.input_pusat_bantuan &&
                !opts.includes(draft.input_pusat_bantuan) && (
                  <option value={draft.input_pusat_bantuan}>
                    {draft.input_pusat_bantuan}
                  </option>
                )}
              {opts.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        );
      }

      case "kategori_pusat_bantuan": {
        const opts = dropdowns.kategori_pusat_bantuan ?? [];
        return (
          <div className="p-1">
            <select
              value={draft.kategori_pusat_bantuan}
              onChange={(e) =>
                updateRowAutoSave(
                  t,
                  { kategori_pusat_bantuan: e.target.value },
                  "instant"
                )
              }
              aria-label={`Kategori Pusat Bantuan ${t.shipment}`}
              className={inlineSelectClass}
            >
              <option value="">— Kategori PB —</option>
              {draft.kategori_pusat_bantuan &&
                !opts.includes(draft.kategori_pusat_bantuan) && (
                  <option value={draft.kategori_pusat_bantuan}>
                    {draft.kategori_pusat_bantuan}
                  </option>
                )}
              {opts.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        );
      }

      case "input_admin_tools": {
        const opts = dropdowns.input_admin_tools ?? [];
        return (
          <div className="p-1">
            <select
              value={draft.input_admin_tools}
              onChange={(e) =>
                updateRowAutoSave(
                  t,
                  { input_admin_tools: e.target.value },
                  "instant"
                )
              }
              aria-label={`Admin Tools ${t.shipment}`}
              className={inlineSelectClass}
            >
              <option value="">— Admin Tools —</option>
              {draft.input_admin_tools &&
                !opts.includes(draft.input_admin_tools) && (
                  <option value={draft.input_admin_tools}>
                    {draft.input_admin_tools}
                  </option>
                )}
              {opts.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        );
      }

      case "gli":
        return (
          <div className="flex items-center justify-center p-1">
            <input
              type="checkbox"
              checked={draft.gli}
              onChange={(e) =>
                updateRowAutoSave(t, { gli: e.target.checked }, "instant")
              }
              aria-label={`GLI ${t.shipment}`}
              className="h-4 w-4 cursor-pointer accent-[#00529B]"
            />
          </div>
        );

      case "status_order_pusat":
        return (
          <div
            className={`${cellPadding} text-[11px] font-semibold text-zinc-700 ${textWrap}`}
            title={t.status_order_pusat ?? undefined}
          >
            {t.status_order_pusat || "—"}
          </div>
        );

      case "ship_date":
        return (
          <div className={`${cellPadding} font-mono text-[11px] text-zinc-700`}>
            {t.ship_date || "—"}
          </div>
        );

      case "order_type":
        return (
          <div className={`${cellPadding} text-[11px] font-semibold text-zinc-700 ${textWrap}`}>
            {t.order_type || "—"}
          </div>
        );

      case "updated_by":
        return (
          <div className={`${cellPadding} text-[11px] font-semibold text-zinc-600 ${textWrap}`}>
            {t.updated_by || "—"}
          </div>
        );

      case "aksi": {
        const errText = errorIds[t.id];
        return (
          <div className="flex items-center justify-center gap-1 p-1">
            {isSaving ? (
              <span
                title="Menyimpan otomatis ke database..."
                className="inline-flex h-7 items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 text-[10px] font-black text-[#00529B]"
              >
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Simpan</span>
              </span>
            ) : errText ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void persistRow(t, draft);
                }}
                title={`${errText} — Klik untuk coba lagi`}
                className="inline-flex h-7 items-center gap-1 rounded border border-red-400 bg-red-50 px-2 text-[10px] font-black text-red-700 hover:bg-red-100"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Ulangi</span>
              </button>
            ) : isSaved ? (
              <span
                title="Perubahan tersimpan otomatis"
                className="inline-flex h-7 items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 text-[10px] font-black text-emerald-700"
              >
                <Check className="h-3 w-3" />
                <span>Oke</span>
              </span>
            ) : null}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDrawer(t);
              }}
              title="Buka panel detail lengkap & riwayat"
              aria-label={`Edit detail ${t.shipment}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900 hover:bg-[#FFF8D6]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenWaChat(t);
              }}
              title="Kirim Chat WhatsApp"
              aria-label={`Chat WA ${t.shipment}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-emerald-700 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      }
    }
  }

  return (
    <div className={isFullMode ? "flex min-h-0 flex-1 flex-col" : "flex flex-col"}>
      {/* Formula Bar ala Excel / Google Sheets */}
      <div className="flex shrink-0 items-center gap-2 border-b border-zinc-300 bg-white px-2.5 py-1.5 text-xs">
        <div
          title="Koordinat sel aktif"
          className="flex h-7 w-14 shrink-0 items-center justify-center rounded border border-zinc-300 bg-zinc-100 font-mono text-xs font-black text-zinc-800"
        >
          {activeCell ? `${activeCell.colLetter}${activeCell.rowNumber}` : "A1"}
        </div>
        <span className="shrink-0 font-serif text-sm font-bold italic text-zinc-400 select-none">
          fx
        </span>
        {activeCell?.colId === "kendala" && activeTicket ? (
          <input
            type="text"
            value={formulaBarValue}
            onChange={(e) =>
              updateRowAutoSave(
                activeTicket,
                { kendala: e.target.value },
                "debounced"
              )
            }
            onBlur={() => flushRowAutoSave(activeTicket)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                flushRowAutoSave(activeTicket);
              }
            }}
            placeholder="Edit kendala (auto-save)..."
            aria-label="Formula bar edit kendala"
            className="h-7 min-w-0 flex-1 rounded border border-zinc-200 bg-zinc-50 px-2 font-semibold text-zinc-900 focus:border-[#00529B] focus:bg-white focus:outline-none"
          />
        ) : (
          <div className="flex h-7 min-w-0 flex-1 items-center truncate rounded bg-zinc-50 px-2 text-zinc-600">
            {activeCell && activeTicket ? (
              <span className="truncate font-semibold text-zinc-900">
                {formulaBarValue || "—"}
              </span>
            ) : (
              <span className="truncate text-zinc-400">
                Auto-Save Aktif: setiap perubahan cell langsung tersimpan otomatis • Seret A, B, C untuk pindah kolom • Tarik tepi kolom untuk atur lebar
              </span>
            )}
          </div>
        )}
      </div>

      {/* Peringatan Auto-Save gagal (jika jaringan terputus) */}
      {errorEntries.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-red-300 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {errorEntries.length} baris gagal auto-save: {errorEntries[0].message}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              for (const item of errorEntries) {
                flushRowAutoSave(item.ticket);
              }
            }}
            className="inline-flex h-7 items-center gap-1 rounded border border-red-700 bg-white px-2.5 text-[11px] font-black text-red-700 hover:bg-red-100"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Coba Simpan Ulang</span>
          </button>
        </div>
      )}

      {/* Grid Spreadsheet */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabel Spreadsheet Monitoring SAPA"
        className={`sheet-grid-container overflow-auto bg-white focus:outline-none ${
          isFullMode ? "min-h-0 flex-1" : "max-h-[calc(100dvh-160px)]"
        }`}
      >
        <table
          style={{ width: totalTableWidth, tableLayout: "fixed" }}
          className="border-separate border-spacing-0 text-left"
        >
          <caption className="sr-only">
            Spreadsheet Monitoring Pesanan SAPA HO
          </caption>
          <colgroup>
            <col style={{ width: ROW_NUM_COL_WIDTH }} />
            {visibleColumns.map((colId) => (
              <col
                key={colId}
                style={{ width: getHoColumnWidth(colId, layoutPrefs) }}
              />
            ))}
          </colgroup>

          <thead className="sticky top-0 z-20">
            {/* Baris Huruf Kolom A, B, C... (Draggable + Resizable) */}
            <tr className="bg-zinc-100 text-center text-[11px] font-bold text-zinc-500 select-none">
              <th
                scope="col"
                style={{ position: "sticky", left: 0, zIndex: 30 }}
                className="border-b border-r border-zinc-300 bg-zinc-200 py-1"
                aria-label="Baris"
              />
              {visibleColumns.map((colId, idx) => {
                const letter = columnIndexToLetter(idx);
                const stickyLeft = stickyOffsets[colId];
                const isFrozenEdge = colId === lastFrozenColId;
                const isDragTarget =
                  dragOverCol === colId && draggingCol !== colId;

                return (
                  <th
                    key={colId}
                    scope="col"
                    draggable
                    onDragStart={(e) => {
                      setDraggingCol(colId);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", colId);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverCol !== colId) setDragOverCol(colId);
                    }}
                    onDragLeave={() => {
                      if (dragOverCol === colId) setDragOverCol(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropColumn(colId);
                    }}
                    onDragEnd={() => {
                      setDraggingCol(null);
                      setDragOverCol(null);
                    }}
                    style={
                      stickyLeft !== undefined
                        ? { position: "sticky", left: stickyLeft, zIndex: 25 }
                        : undefined
                    }
                    title={`Seret kolom ${letter} (${HO_SHEET_COLUMN_MAP[colId].label}) untuk tukar urutan`}
                    className={`relative cursor-grab border-b border-r border-zinc-300 py-1 active:cursor-grabbing ${
                      isDragTarget
                        ? "bg-blue-200 text-[#00529B]"
                        : stickyLeft !== undefined
                          ? "bg-zinc-200 text-zinc-700"
                          : "bg-zinc-100"
                    } ${isFrozenEdge ? "border-r-2 border-r-zinc-500" : ""}`}
                  >
                    <span className="inline-flex items-center gap-0.5">
                      <GripVertical className="h-3 w-3 opacity-45" />
                      {letter}
                    </span>
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Ubah lebar kolom ${HO_SHEET_COLUMN_MAP[colId].label}`}
                      data-resizing={resizingCol === colId ? "true" : "false"}
                      onPointerDown={(e) => startColumnResize(e, colId)}
                      onDoubleClick={() => resetColumnWidth(colId)}
                      className="sheet-resizer"
                    />
                  </th>
                );
              })}
            </tr>

            {/* Baris Header Nama Kolom (Sortable A-Z / Z-A) */}
            <tr className="text-[11px] font-black uppercase tracking-wide">
              <th
                scope="col"
                style={{ position: "sticky", left: 0, zIndex: 30 }}
                className="border-b border-r border-zinc-300 bg-zinc-100 py-2 text-center text-zinc-500 select-none"
              >
                1
              </th>
              {visibleColumns.map((colId) => {
                const colDef = HO_SHEET_COLUMN_MAP[colId];
                const stickyLeft = stickyOffsets[colId];
                const isFrozenEdge = colId === lastFrozenColId;
                const isSorted = sortBy === colId;

                const headerClass = colDef.editable
                  ? colId === "aksi"
                    ? "bg-zinc-900 text-white border-r-zinc-700"
                    : "bg-[#FEF3C7] text-zinc-950 border-r-amber-300"
                  : "bg-zinc-900 text-white border-r-zinc-700";

                return (
                  <th
                    key={colId}
                    scope="col"
                    aria-sort={
                      isSorted
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    style={
                      stickyLeft !== undefined
                        ? { position: "sticky", left: stickyLeft, zIndex: 25 }
                        : undefined
                    }
                    className={`relative border-b border-b-zinc-400 border-r ${headerClass} ${
                      isFrozenEdge ? "border-r-2 border-r-[#FFD100]" : ""
                    }`}
                  >
                    {colDef.sortable ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(colId)}
                        title={`Urutkan ${colDef.label} (A–Z / Z–A)`}
                        className={`flex min-h-[34px] w-full items-center gap-1 px-2.5 py-1.5 text-left text-[11px] font-black uppercase tracking-wide focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FFD100] ${
                          colDef.align === "center"
                            ? "justify-center"
                            : "justify-between"
                        }`}
                      >
                        <span className="truncate">{colDef.label}</span>
                        {isSorted ? (
                          sortDir === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5 shrink-0 text-[#FFD100]" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 shrink-0 text-[#FFD100]" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 shrink-0 opacity-40" />
                        )}
                      </button>
                    ) : (
                      <div
                        className={`flex min-h-[34px] items-center px-2.5 py-1.5 ${
                          colDef.align === "center" ? "justify-center" : ""
                        }`}
                      >
                        <span className="truncate">{colDef.label}</span>
                      </div>
                    )}
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Ubah lebar kolom ${colDef.label}`}
                      data-resizing={resizingCol === colId ? "true" : "false"}
                      onPointerDown={(e) => startColumnResize(e, colId)}
                      onDoubleClick={() => resetColumnWidth(colId)}
                      className="sheet-resizer"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {tickets.map((t, rowIdx) => {
              const rowNumber = rowIdx + 2;
              const draft = getRowDraft(t);
              const isDirty = Boolean(drafts[t.id]);
              const isSaving = Boolean(savingIds[t.id]);
              const isSaved = Boolean(savedIds[t.id]);
              const isYesterday = Boolean(t.tanggal && t.tanggal < referenceToday);

              const rowBg = isDirty
                ? "bg-amber-50/80"
                : isYesterday
                  ? "bg-amber-50/35"
                  : rowIdx % 2 === 1
                    ? "bg-zinc-50/60"
                    : "bg-white";
              const stickyBg = isDirty
                ? "bg-[#FFFBEB]"
                : isYesterday
                  ? "bg-[#FFFDF0]"
                  : rowIdx % 2 === 1
                    ? "bg-[#FAFAFA]"
                    : "bg-white";

              return (
                <tr
                  key={`${t.tanggal}-${t.id}`}
                  className={`${rowBg} hover:bg-blue-50/40`}
                >
                  <th
                    scope="row"
                    style={{ position: "sticky", left: 0, zIndex: 10 }}
                    className={`border-b border-r border-zinc-300 py-1 text-center text-xs font-bold select-none ${
                      activeCell?.ticketId === t.id
                        ? "bg-blue-100 text-[#00529B]"
                        : "bg-zinc-100 text-zinc-500"
                    }`}
                  >
                    {rowNumber}
                  </th>

                  {visibleColumns.map((colId, colIdx) => {
                    const colLetter = columnIndexToLetter(colIdx);
                    const stickyLeft = stickyOffsets[colId];
                    const isFrozenEdge = colId === lastFrozenColId;
                    const isActive =
                      activeCell?.ticketId === t.id &&
                      activeCell?.colId === colId;
                    const colDef = HO_SHEET_COLUMN_MAP[colId];

                    return (
                      <td
                        key={colId}
                        onClick={() =>
                          setActiveCell({
                            ticketId: t.id,
                            colId,
                            rowNumber,
                            colLetter,
                          })
                        }
                        style={
                          stickyLeft !== undefined
                            ? { position: "sticky", left: stickyLeft, zIndex: 5 }
                            : undefined
                        }
                        className={`border-b border-r border-zinc-200 align-middle ${
                          stickyLeft !== undefined ? stickyBg : ""
                        } ${isFrozenEdge ? "border-r-2 border-r-zinc-400" : ""} ${
                          isActive
                            ? "sheet-cell-active"
                            : colDef.editable
                              ? "sheet-cell-focus"
                              : ""
                        }`}
                      >
                        {renderCell(
                          colId,
                          t,
                          draft,
                          rowNumber,
                          isDirty,
                          isSaving,
                          isSaved
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
