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
  Download,
  ExternalLink,
  Eye,
  FolderTree,
  GripHorizontal,
  GripVertical,
  Inbox,
  LayoutList,
  Loader2,
  Maximize2,
  MessageSquareShare,
  Minimize2,
  PackageCheck,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Table2,
  Truck,
  X,
} from "lucide-react";
import {
  AcFeedbackBatchModal,
  isSpecialRequestFeedbackReady,
  isSpecialRequestNeedsAcAction,
} from "@/components/pengajuan/ac-feedback-batch-modal";
import {
  buildProofDownloadFilename,
  ProofPhotoCell,
  startProofImageDrag,
} from "@/components/pengajuan/proof-photo-cell";
import {
  getAcCleanDescription,
  getAcReasonLabel,
  SpecialRequestsDetailView,
} from "@/components/pengajuan/special-requests-detail-view";
import { AlertBanner } from "@/components/ui/alert-banner";
import { formatTanggalIndo, getTodayDateWIB } from "@/lib/utils";
import {
  getActiveNodesForKind,
  getStatusMonitoringPillClasses,
} from "@/lib/workflow-status";
import type {
  GroupedDropdownOptions,
  SessionUser,
  SpecialRequestItem,
  SpecialRequestKind,
  SpecialRequestSummary,
  WorkflowNode,
} from "@/types/database";

type KindFilter =
  | "ALL"
  | "REQ_BATAL"
  | "TIDAK_BISA_POD"
  | "OTHER_AC"
  | "AKAN_DIKIRIM"
  | "SELESAI_KIRIM"
  | "DC_BELUM";
type StateFilter = "ALL" | "PENDING" | "PROCESSED";
type DisplayMode = "spreadsheet" | "detail";

const PENGAJUAN_DISPLAY_MODE_KEY = "ho:pengajuan_display_mode_v2";

type PengajuanColId =
  | "jenis"
  | "shipment"
  | "konsumen"
  | "toko"
  | "alasan_ac"
  | "deskripsi_ac"
  | "bukti"
  | "status"
  | "waktu";

interface ColDef {
  id: PengajuanColId;
  label: string;
  width: number;
  minWidth: number;
}

const DEFAULT_COLUMNS: ColDef[] = [
  { id: "jenis", label: "JENIS", width: 132, minWidth: 108 },
  { id: "shipment", label: "NO. SHIPMENT", width: 172, minWidth: 145 },
  { id: "konsumen", label: "NAMA KONSUMEN", width: 155, minWidth: 115 },
  { id: "toko", label: "TOKO", width: 195, minWidth: 140 },
  { id: "alasan_ac", label: "ALASAN / GRUPING AC", width: 195, minWidth: 145 },
  {
    id: "deskripsi_ac",
    label: "DESKRIPSI / KENDALA AC (KLIK SALIN)",
    width: 295,
    minWidth: 190,
  },
  { id: "bukti", label: "BUKTI", width: 102, minWidth: 90 },
  { id: "status", label: "STATUS MONITORING", width: 185, minWidth: 150 },
  { id: "waktu", label: "WAKTU & DETAIL", width: 172, minWidth: 148 },
];

const COL_MAP: Record<PengajuanColId, ColDef> = Object.fromEntries(
  DEFAULT_COLUMNS.map((c) => [c.id, c])
) as Record<PengajuanColId, ColDef>;

function colLetter(idx: number): string {
  let n = idx;
  let s = "";
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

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
  otherAcPending: 0,
  otherAcDone: 0,
  otherAcTotal: 0,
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

function formatShortTimeWib(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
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

function kindBadgeInfo(kind: SpecialRequestKind) {
  switch (kind) {
    case "REQ_BATAL":
      return {
        label: "REQ BATAL",
        shortLabel: "REQ BATAL",
        cls: "border-red-900 bg-[#E31E24] text-white",
        icon: Ban,
      };
    case "TIDAK_BISA_POD":
      return {
        label: "TIDAK BISA POD",
        shortLabel: "TDK BISA POD",
        cls: "border-amber-900 bg-amber-600 text-white",
        icon: PackageCheck,
      };
    case "AKAN_DIKIRIM":
      return {
        label: "AKAN DIKIRIM",
        shortLabel: "AKAN KIRIM",
        cls: "border-sky-900 bg-[#00529B] text-white",
        icon: Truck,
      };
    case "SELESAI_KIRIM":
      return {
        label: "SELESAI KIRIM",
        shortLabel: "SELESAI",
        cls: "border-emerald-900 bg-emerald-700 text-white",
        icon: CheckCircle2,
      };
    case "DC_BELUM":
      return {
        label: "DC BELUM KIRIM",
        shortLabel: "DC BELUM",
        cls: "border-zinc-900 bg-zinc-800 text-white",
        icon: Clock,
      };
    default:
      return {
        label: "INPUT AC/AM",
        shortLabel: "AC / AM",
        cls: "border-zinc-900 bg-zinc-600 text-white",
        icon: Inbox,
      };
  }
}

export function SpecialRequestsWorkspace({
  user,
}: SpecialRequestsWorkspaceProps) {
  const searchParams = useSearchParams();
  const urlKindParam = (searchParams.get("kind") ?? "").toUpperCase();
  const urlStateParam = (searchParams.get("state") ?? "").toUpperCase();
  const urlSearchParam = searchParams.get("q") ?? "";

  const initialKind: KindFilter =
    urlKindParam === "REQ_BATAL" ||
    urlKindParam === "TIDAK_BISA_POD" ||
    urlKindParam === "OTHER_AC"
      ? (urlKindParam as KindFilter)
      : "ALL";
  const initialState: StateFilter =
    urlStateParam === "PENDING" ||
    urlStateParam === "PROCESSED" ||
    urlStateParam === "ALL"
      ? (urlStateParam as StateFilter)
      : "ALL";

  const [tanggal, setTanggal] = useState<string>(() => getTodayDateWIB());
  const [includeYesterday, setIncludeYesterday] = useState(true);
  const [kindFilter, setKindFilter] = useState<KindFilter>(initialKind);
  const [stateFilter, setStateFilter] = useState<StateFilter>(initialState);
  const [picFilter, setPicFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>(urlSearchParam);

  const [summary, setSummary] = useState<SpecialRequestSummary>(EMPTY_SUMMARY);
  const [items, setItems] = useState<SpecialRequestItem[]>([]);
  const [activePics, setActivePics] = useState<string[]>([]);
  const [workflowNodes, setWorkflowNodes] = useState<WorkflowNode[]>([]);
  const [dropdowns, setDropdowns] = useState<GroupedDropdownOptions>({});

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSyncLabel, setLastSyncLabel] = useState<string>("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("spreadsheet");
  const [isFullMode, setIsFullMode] = useState(false);
  const [fullHeight, setFullHeight] = useState<number | null>(null);

  const [savingRowIds, setSavingRowIds] = useState<Record<number, boolean>>({});
  const [savedRowIds, setSavedRowIds] = useState<Record<number, boolean>>({});
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [kendalaDrafts, setKendalaDrafts] = useState<Record<number, string>>(
    {}
  );
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [copiedDescId, setCopiedDescId] = useState<number | null>(null);
  const [inspectItemId, setInspectItemId] = useState<number | null>(null);
  const [previewProofItem, setPreviewProofItem] =
    useState<SpecialRequestItem | null>(null);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackTarget, setFeedbackTarget] = useState<{
    key: string | null;
    role: "AC" | "AM";
  }>({ key: null, role: "AC" });

  function openFeedbackModalForItem(item?: SpecialRequestItem) {
    if (!item) {
      setFeedbackTarget({ key: null, role: "AC" });
      setShowFeedbackModal(true);
      return;
    }
    const useAm =
      (item.source_kind === "AM" && Boolean(item.nama_am?.trim())) ||
      (!item.nama_ac?.trim() && Boolean(item.nama_am?.trim()));
    if (useAm && item.nama_am?.trim()) {
      setFeedbackTarget({ key: item.nama_am.trim(), role: "AM" });
    } else if (item.nama_ac?.trim()) {
      setFeedbackTarget({ key: item.nama_ac.trim(), role: "AC" });
    } else {
      setFeedbackTarget({ key: null, role: "AC" });
    }
    setShowFeedbackModal(true);
  }

  const feedbackStats = useMemo(() => {
    const recipientSet = new Set<string>();
    let needsActionCount = 0;
    for (const it of items) {
      if (!isSpecialRequestFeedbackReady(it)) continue;
      const key =
        it.nama_ac?.trim().toUpperCase() ||
        it.nama_am?.trim().toUpperCase() ||
        "";
      if (key) recipientSet.add(key);
      if (isSpecialRequestNeedsAcAction(it, workflowNodes)) {
        needsActionCount += 1;
      }
    }
    return { readyAcCount: recipientSet.size, needsActionCount };
  }, [items, workflowNodes]);
  const [activeCell, setActiveCell] = useState<{
    rowId: number;
    colId: PengajuanColId;
    coord: string;
    value: string;
  } | null>(null);

  // Column order & width state (spreadsheet feel)
  const [colOrder, setColOrder] = useState<PengajuanColId[]>(() =>
    DEFAULT_COLUMNS.map((c) => c.id)
  );
  const [colWidths, setColWidths] = useState<Partial<Record<PengajuanColId, number>>>(
    {}
  );
  const [draggingCol, setDraggingCol] = useState<PengajuanColId | null>(null);
  const [dragOverCol, setDragOverCol] = useState<PengajuanColId | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const workbookRef = useRef<HTMLDivElement | null>(null);
  const kendalaTimersRef = useRef<Record<number, number>>({});
  const savedFadeTimersRef = useRef<Record<number, number>>({});
  const copiedDescTimerRef = useRef<number | null>(null);

  // Sinkronisasi filter saat berpindah via tautan query URL (mis. dari #06 Menu Utama -> ?state=PENDING)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (
        urlKindParam === "REQ_BATAL" ||
        urlKindParam === "TIDAK_BISA_POD" ||
        urlKindParam === "OTHER_AC" ||
        urlKindParam === "ALL"
      ) {
        setKindFilter(urlKindParam as KindFilter);
      }
      if (
        urlStateParam === "PENDING" ||
        urlStateParam === "PROCESSED" ||
        urlStateParam === "ALL"
      ) {
        setStateFilter(urlStateParam as StateFilter);
      }
      if (urlSearchParam) {
        setSearchQuery(urlSearchParam);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [urlKindParam, urlStateParam, urlSearchParam]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(PENGAJUAN_DISPLAY_MODE_KEY);
        if (saved === "detail" || saved === "spreadsheet") {
          setDisplayMode(saved);
        }
      } catch {
        // ignore storage error
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const handleChangeDisplayMode = useCallback((mode: DisplayMode) => {
    setDisplayMode(mode);
    try {
      window.localStorage.setItem(PENGAJUAN_DISPLAY_MODE_KEY, mode);
    } catch {
      // ignore storage error
    }
  }, []);

  useEffect(() => {
    const kMap = kendalaTimersRef.current;
    const sMap = savedFadeTimersRef.current;
    return () => {
      Object.values(kMap).forEach((id) => window.clearTimeout(id));
      Object.values(sMap).forEach((id) => window.clearTimeout(id));
      if (copiedDescTimerRef.current) {
        window.clearTimeout(copiedDescTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback(
    (message: string, tone: "success" | "error" = "success") => {
      setToast({ message, tone });
      window.setTimeout(() => {
        setToast((cur) => (cur?.message === message ? null : cur));
      }, 3200);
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
          cache: "no-cache",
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
        if (Array.isArray(data.activePics)) setActivePics(data.activePics);
        if (Array.isArray(data.workflowNodes)) {
          setWorkflowNodes(data.workflowNodes);
        }
        if (data.dropdowns) setDropdowns(data.dropdowns);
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchData({ silent: items.length > 0 });
    }, 100);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchData]);

  // Dengarkan SSE global (dari HoAppShell) + fallback ringan hemat Egress (tanpa fresh=1!)
  useEffect(() => {
    if (!autoRefresh) return;
    let sseConnected = false;
    let debounceTimer: number | null = null;

    function onSseStatus(ev: Event) {
      sseConnected = Boolean((ev as CustomEvent<boolean>).detail);
    }

    function onSseUpdate() {
      sseConnected = true;
      if (document.visibilityState !== "visible") return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (document.visibilityState === "visible") {
          void fetchData({ silent: true, fresh: false });
        }
      }, 350);
    }

    window.addEventListener("sapa:sse-status", onSseStatus);
    window.addEventListener("sapa:sse-update", onSseUpdate);

    // Fallback 2 menit (fresh: false -> pakai RAM cache + Smart Header Check + ETag 304) hanya jika SSE putus
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible" && !sseConnected) {
        void fetchData({ silent: true, fresh: false });
      }
    }, 120_000);
    return () => {
      window.removeEventListener("sapa:sse-status", onSseStatus);
      window.removeEventListener("sapa:sse-update", onSseUpdate);
      window.clearInterval(interval);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
    };
  }, [autoRefresh, fetchData]);

  // Tinggi pas layar saat Mode Full aktif
  useEffect(() => {
    if (!isFullMode) return;
    function measure() {
      const el = workbookRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      setFullHeight(Math.max(380, Math.floor(window.innerHeight - top - 14)));
    }
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
    };
  }, [isFullMode]);

  // Tombol Escape: tutup modal bukti foto -> modal detail order -> mode full
  useEffect(() => {
    function onEsc(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (previewProofItem) {
        setPreviewProofItem(null);
      } else if (inspectItemId !== null) {
        setInspectItemId(null);
      } else if (isFullMode) {
        setIsFullMode(false);
      }
    }
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [previewProofItem, inspectItemId, isFullMode]);

  const submitRowUpdate = useCallback(
    async (
      item: SpecialRequestItem,
      payload: {
        action?: string;
        nodeId?: string;
        status?: string;
        grouping?: string;
        clearGrouping?: boolean;
        kendala?: string;
      }
    ) => {
      setSavingRowIds((prev) => ({ ...prev, [item.id]: true }));
      setRowErrors((prev) => {
        if (!prev[item.id]) return prev;
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      try {
        const res = await fetch(`/api/special-requests/${item.id}/process`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(
            data?.error?.reason ||
              data?.error?.title ||
              "Gagal menyimpan proses PIC."
          );
        }

        setSavedRowIds((prev) => ({ ...prev, [item.id]: true }));
        if (savedFadeTimersRef.current[item.id]) {
          window.clearTimeout(savedFadeTimersRef.current[item.id]);
        }
        savedFadeTimersRef.current[item.id] = window.setTimeout(() => {
          setSavedRowIds((prev) => {
            if (!prev[item.id]) return prev;
            const next = { ...prev };
            delete next[item.id];
            return next;
          });
        }, 2500);

        await fetchData({ silent: true, fresh: false });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Gagal menyimpan baris.";
        setRowErrors((prev) => ({ ...prev, [item.id]: msg }));
        showToast(msg, "error");
      } finally {
        setSavingRowIds((prev) => ({ ...prev, [item.id]: false }));
      }
    },
    [fetchData, showToast]
  );

  function handleKendalaChange(item: SpecialRequestItem, nextVal: string) {
    setKendalaDrafts((prev) => ({ ...prev, [item.id]: nextVal }));
    if (kendalaTimersRef.current[item.id]) {
      window.clearTimeout(kendalaTimersRef.current[item.id]);
    }
    kendalaTimersRef.current[item.id] = window.setTimeout(() => {
      delete kendalaTimersRef.current[item.id];
      void submitRowUpdate(item, { action: "INLINE_EDIT", kendala: nextVal });
    }, 650);
  }

  function flushKendalaSave(item: SpecialRequestItem) {
    if (kendalaTimersRef.current[item.id]) {
      window.clearTimeout(kendalaTimersRef.current[item.id]);
      delete kendalaTimersRef.current[item.id];
    }
    const val = kendalaDrafts[item.id];
    if (val !== undefined && val !== (item.kendala ?? "")) {
      void submitRowUpdate(item, { action: "INLINE_EDIT", kendala: val });
    }
  }

  function handleCopyShipment(item: SpecialRequestItem) {
    navigator.clipboard?.writeText(item.shipment).catch(() => {});
    setCopiedId(item.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === item.id ? null : cur));
    }, 1200);
  }

  const handleCopyDescription = useCallback(
    (item: SpecialRequestItem, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      navigator.clipboard?.writeText(trimmed).catch(() => {});
      setCopiedDescId(item.id);
      if (copiedDescTimerRef.current) {
        window.clearTimeout(copiedDescTimerRef.current);
      }
      copiedDescTimerRef.current = window.setTimeout(() => {
        setCopiedDescId((cur) => (cur === item.id ? null : cur));
      }, 1500);
      showToast("Deskripsi / Kendala AC disalin ke clipboard.", "success");
    },
    [showToast]
  );

  const inspectItem = useMemo(
    () =>
      inspectItemId === null
        ? null
        : items.find((i) => i.id === inspectItemId) ?? null,
    [items, inspectItemId]
  );

  function startColResize(
    e: React.PointerEvent<HTMLDivElement>,
    colId: PengajuanColId
  ) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const def = COL_MAP[colId];
    const startW = colWidths[colId] ?? def.width;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(def.minWidth, Math.min(460, Math.round(startW + ev.clientX - startX)));
      setColWidths((prev) => ({ ...prev, [colId]: next }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleColDrop(targetCol: PengajuanColId) {
    if (!draggingCol || draggingCol === targetCol) {
      setDraggingCol(null);
      setDragOverCol(null);
      return;
    }
    setColOrder((prev) => {
      const next = [...prev];
      const from = next.indexOf(draggingCol);
      const to = next.indexOf(targetCol);
      if (from < 0 || to < 0) return prev;
      next.splice(from, 1);
      next.splice(to, 0, draggingCol);
      return next;
    });
    setDraggingCol(null);
    setDragOverCol(null);
  }

  const picOptions = useMemo(() => {
    const set = new Set<string>(activePics);
    for (const item of items) {
      if (item.pic?.trim()) set.add(item.pic.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"));
  }, [activePics, items]);

  const statusDropdownChoices = useMemo(
    () =>
      Array.from(
        new Set([
          ...(dropdowns.status ?? [
            "Selesai",
            "Proses",
            "Eskalasi Pusat Bantuan",
            "Menunggu Konfirmasi Toko",
            "Belum",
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

  const totalTableWidth = useMemo(
    () =>
      44 +
      colOrder.reduce((sum, id) => sum + (colWidths[id] ?? COL_MAP[id].width), 0),
    [colOrder, colWidths]
  );

  return (
    <main
      className={`w-full px-3 sm:px-5 lg:px-6 ${
        isFullMode ? "space-y-0 py-3" : "space-y-4 py-4"
      }`}
    >
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[70] flex items-center gap-2 rounded-xl border-2 border-zinc-900 px-4 py-2.5 text-xs font-extrabold shadow-[3px_3px_0px_#18181B] sm:text-sm ${
            toast.tone === "error"
              ? "bg-[#E31E24] text-white"
              : "bg-emerald-700 text-white"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{toast.message}</span>
        </div>
      )}

      {!isFullMode && (
        <>
          {/* Header Halaman */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#E31E24] px-2.5 py-0.5 text-xs font-black uppercase text-white">
                  <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
                  Validasi &amp; Proses Semua PIC
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-black text-emerald-800">
                  <span
                    className={`h-2 w-2 rounded-full bg-emerald-600 ${
                      autoRefresh ? "animate-pulse" : ""
                    }`}
                  />
                  {autoRefresh ? "LIVE SSE" : "Auto-Refresh Dijeda"}
                </span>
                {lastSyncLabel && (
                  <span className="font-mono text-[11px] font-bold text-zinc-500">
                    Sync: {lastSyncLabel} WIB
                  </span>
                )}
              </div>
              <h1 className="mt-1.5 text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
                Pengajuan &amp; Validasi AC / AM
              </h1>
              <p className="text-xs font-medium text-zinc-600">
                Fokus pantauan pengajuan <strong>AC/AM</strong> yang perlu follow up PIC (<strong>REQ BATAL</strong>, <strong>Tidak Bisa POD</strong>, dan <strong>DC Belum Kirim</strong>). Pesanan <strong>AKAN DIKIRIM</strong> &amp; <strong>SELESAI KIRIM</strong> otomatis tidak masuk antrean.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openFeedbackModalForItem()}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3 text-xs font-black shadow-[2px_2px_0px_#18181B] transition cursor-pointer ${
                  feedbackStats.needsActionCount > 0
                    ? "bg-orange-500 text-white hover:bg-orange-600"
                    : feedbackStats.readyAcCount > 0
                      ? "bg-[#107C41] text-white hover:bg-[#0B5A30]"
                      : "bg-white text-zinc-700 hover:bg-zinc-100"
                }`}
                title="Kirim balasan WA ke AC / AM (gabung banyak pesanan dalam 1 chat sederhana)"
              >
                <MessageSquareShare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chat Balik WA AC/AM</span>
                {feedbackStats.readyAcCount > 0 && (
                  <span className="rounded-md bg-black/20 px-1.5 py-0.5 text-[10.5px] font-black">
                    {feedbackStats.readyAcCount}
                  </span>
                )}
              </button>

              {user.role === "super_admin" && (
                <Link
                  href="/admin/?tab=dropdowns"
                  prefetch={false}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] px-3 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] transition hover:bg-[#FFD100]"
                  title="Atur daftar & warna STATUS MONITORING per jenis pengajuan"
                >
                  <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Atur Opsi &amp; Warna</span>
                </Link>
              )}
              <div
                role="group"
                aria-label="Pilih mode tampilan pengajuan"
                className="inline-flex h-9 items-center rounded-xl border-2 border-zinc-900 bg-zinc-100 p-0.5 shadow-[2px_2px_0px_#18181B]"
              >
                <button
                  type="button"
                  onClick={() => handleChangeDisplayMode("spreadsheet")}
                  aria-pressed={displayMode === "spreadsheet"}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black transition cursor-pointer ${
                    displayMode === "spreadsheet"
                      ? "bg-[#00529B] text-white"
                      : "text-zinc-700 hover:bg-zinc-200"
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Spreadsheet</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeDisplayMode("detail")}
                  aria-pressed={displayMode === "detail"}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black transition cursor-pointer ${
                    displayMode === "detail"
                      ? "bg-[#00529B] text-white"
                      : "text-zinc-700 hover:bg-zinc-200"
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Kartu Detail</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsFullMode(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#00529B] px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-blue-800"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Mode Full</span>
              </button>

              {user.role === "super_admin" && (
                <Link
                  href="/admin/?tab=dropdowns"
                  prefetch={false}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] px-3 text-xs font-black text-zinc-900 hover:bg-amber-200"
                >
                  <FolderTree className="h-3.5 w-3.5 text-[#00529B]" />
                  <span>Atur Flow Node Aksi</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => setAutoRefresh((v) => !v)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3 text-xs font-extrabold transition ${
                  autoRefresh
                    ? "bg-emerald-50 text-emerald-900"
                    : "bg-zinc-100 text-zinc-700"
                }`}
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{autoRefresh ? "Live Aktif" : "Jeda"}</span>
              </button>

              <button
                type="button"
                onClick={() => void fetchData({ silent: true, fresh: true })}
                disabled={refreshing}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-extrabold text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFF8D6] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#00529B] ${
                    refreshing ? "animate-spin" : ""
                  }`}
                />
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          {/* Kartu Ringkas */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setKindFilter("ALL");
                setStateFilter("PENDING");
              }}
              className={`rounded-2xl border-2 border-zinc-900 p-3.5 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
                stateFilter === "PENDING" ? "bg-[#FFD100]" : "bg-white"
              }`}
            >
              <span className="text-[11px] font-black uppercase text-zinc-600">
                Menunggu Validasi / Proses
              </span>
              <p className="mt-1 text-2xl font-black text-zinc-900">
                {summary.totalPending.toLocaleString("id-ID")}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setKindFilter("REQ_BATAL");
                setStateFilter("ALL");
              }}
              className={`rounded-2xl border-2 border-zinc-900 p-3.5 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
                kindFilter === "REQ_BATAL" ? "bg-red-50" : "bg-white"
              }`}
            >
              <span className="text-[11px] font-black uppercase text-[#B91C1C]">
                REQ BATAL
              </span>
              <p className="mt-1 text-2xl font-black text-[#E31E24]">
                {summary.reqBatalTotal.toLocaleString("id-ID")}{" "}
                <span className="text-xs font-bold text-zinc-600">
                  ({summary.reqBatalPending} tunggu)
                </span>
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setKindFilter("TIDAK_BISA_POD");
                setStateFilter("ALL");
              }}
              className={`rounded-2xl border-2 border-zinc-900 p-3.5 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
                kindFilter === "TIDAK_BISA_POD" ? "bg-amber-50" : "bg-white"
              }`}
            >
              <span className="text-[11px] font-black uppercase text-amber-800">
                Tidak Bisa POD
              </span>
              <p className="mt-1 text-2xl font-black text-amber-900">
                {summary.tidakPodTotal.toLocaleString("id-ID")}{" "}
                <span className="text-xs font-bold text-zinc-600">
                  ({summary.tidakPodPending} tunggu)
                </span>
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setKindFilter("OTHER_AC");
                setStateFilter("ALL");
              }}
              className={`rounded-2xl border-2 border-zinc-900 p-3.5 text-left shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 ${
                kindFilter === "OTHER_AC" ? "bg-blue-50" : "bg-white"
              }`}
            >
              <span className="text-[11px] font-black uppercase text-[#00529B]">
                DC Belum / Lainnya
              </span>
              <p className="mt-1 text-2xl font-black text-[#00529B]">
                {(summary.otherAcTotal ?? 0).toLocaleString("id-ID")}{" "}
                <span className="text-xs font-bold text-zinc-600">
                  ({summary.otherAcPending ?? 0} validasi)
                </span>
              </p>
            </button>
          </div>

          {/* Bar Filter */}
          <search className="rounded-2xl border-2 border-zinc-900 bg-white p-3 shadow-[3px_3px_0px_#18181B]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "ALL", label: `Semua (${summary.totalAll})` },
                    { id: "REQ_BATAL", label: `REQ BATAL (${summary.reqBatalTotal})` },
                    {
                      id: "TIDAK_BISA_POD",
                      label: `Tidak Bisa POD (${summary.tidakPodTotal})`,
                    },
                    {
                      id: "OTHER_AC",
                      label: `DC Belum / Lainnya (${summary.otherAcTotal ?? 0})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setKindFilter(tab.id)}
                    className={`h-8 rounded-xl border-2 px-3 text-xs font-black transition ${
                      kindFilter === tab.id
                        ? "border-zinc-900 bg-[#00529B] text-white"
                        : "border-zinc-300 bg-zinc-50 text-zinc-700 hover:border-zinc-900"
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
                    className={`h-8 rounded-xl border-2 px-2.5 text-xs font-bold transition ${
                      stateFilter === st.id
                        ? "border-zinc-900 bg-[#FFD100] text-zinc-900"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-900"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-8 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-2 text-xs font-bold">
                  <Calendar className="h-3.5 w-3.5 text-[#00529B]" />
                  <input
                    type="date"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    aria-label="Pilih tanggal pengajuan"
                    className="bg-transparent font-bold focus:outline-none"
                  />
                </label>

                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-2.5 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={includeYesterday}
                    onChange={(e) => setIncludeYesterday(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#00529B]"
                  />
                  <span>+ Kemarin</span>
                </label>

                <select
                  value={picFilter}
                  onChange={(e) => setPicFilter(e.target.value)}
                  aria-label="Filter PIC"
                  className="h-8 rounded-xl border border-zinc-900 bg-white px-2 text-xs font-bold"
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

                <div className="relative w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari shipment / toko / AC..."
                    className="h-8 w-full rounded-xl border-2 border-zinc-900 bg-white pl-8 pr-2 text-xs font-bold placeholder:text-zinc-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </search>
        </>
      )}

      {errorMsg && (
        <AlertBanner
          variant="error"
          title="Gagal Memuat Data Pengajuan"
          description={errorMsg}
          actionHint="Tekan Segarkan untuk mencoba ulang."
        />
      )}

      {/* Workbook Spreadsheet Pengajuan AC/AM */}
      <div
        ref={workbookRef}
        style={
          isFullMode
            ? { height: fullHeight ?? "calc(100dvh - 92px)" }
            : undefined
        }
        className="flex flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B]"
      >
        {/* Toolbar Top Workbook */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-zinc-100 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-black text-zinc-900">
            <span>
              {displayMode === "detail"
                ? `Detail Pengajuan AC/AM (${items.length.toLocaleString("id-ID")} pesanan)`
                : `Spreadsheet Pengajuan AC/AM (${items.length.toLocaleString("id-ID")} baris)`}
            </span>
            <span className="font-bold text-zinc-500">
              • {formatTanggalIndo(tanggal)}
              {includeYesterday ? " + Kemarin" : ""}
            </span>
            {refreshing && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00529B]" />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Ganti tampilan spreadsheet atau detail"
              className="inline-flex items-center rounded-lg border border-zinc-900 bg-white p-0.5"
            >
              <button
                type="button"
                onClick={() => handleChangeDisplayMode("spreadsheet")}
                aria-pressed={displayMode === "spreadsheet"}
                className={`inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-black transition cursor-pointer ${
                  displayMode === "spreadsheet"
                    ? "bg-[#00529B] text-white"
                    : "text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                <Table2 className="h-3 w-3" aria-hidden="true" />
                <span>Spreadsheet</span>
              </button>
              <button
                type="button"
                onClick={() => handleChangeDisplayMode("detail")}
                aria-pressed={displayMode === "detail"}
                className={`inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-black transition cursor-pointer ${
                  displayMode === "detail"
                    ? "bg-[#00529B] text-white"
                    : "text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                <LayoutList className="h-3 w-3" aria-hidden="true" />
                <span>Detail</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => openFeedbackModalForItem()}
              className={`inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-900 px-2.5 text-[11px] font-black cursor-pointer ${
                feedbackStats.needsActionCount > 0
                  ? "bg-orange-500 text-white hover:bg-orange-600"
                  : feedbackStats.readyAcCount > 0
                    ? "bg-[#107C41] text-white hover:bg-[#0B5A30]"
                    : "bg-white text-zinc-800 hover:bg-[#FFF8D6]"
              }`}
              title="Kirim balasan WA ke AC / AM"
            >
              <MessageSquareShare className="h-3 w-3" aria-hidden="true" />
              <span>Balas WA ({feedbackStats.readyAcCount})</span>
            </button>

            <Link
              href="/monitoring/"
              prefetch={false}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-900 bg-white px-2.5 text-[11px] font-black text-zinc-900 hover:bg-[#FFF8D6]"
            >
              <Activity className="h-3 w-3 text-[#00529B]" />
              <span>Monitoring Utama</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsFullMode((v) => !v)}
              className={`inline-flex h-7 items-center gap-1 rounded-lg border-2 border-zinc-900 px-2.5 text-[11px] font-black ${
                isFullMode
                  ? "bg-[#FFD100] text-zinc-950"
                  : "bg-white text-zinc-900 hover:bg-zinc-200"
              }`}
            >
              {isFullMode ? (
                <>
                  <Minimize2 className="h-3 w-3" />
                  <span>Keluar Mode Full</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3 w-3" />
                  <span>Mode Full</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Formula Bar (Khusus Mode Spreadsheet) */}
        {displayMode === "spreadsheet" && (
          <div className="flex shrink-0 items-center gap-2 border-b border-zinc-300 bg-white px-2.5 py-1.5 text-xs">
            <div className="flex h-7 w-12 shrink-0 items-center justify-center rounded border border-zinc-300 bg-zinc-100 font-mono text-xs font-black text-zinc-800">
              {activeCell ? activeCell.coord : "A1"}
            </div>
            <span className="shrink-0 font-serif text-sm font-bold italic text-zinc-400">
              fx
            </span>
            <div className="flex h-7 min-w-0 flex-1 items-center truncate rounded bg-zinc-50 px-2 text-zinc-600">
              {activeCell ? (
                <span className="truncate font-semibold text-zinc-900">
                  {activeCell.value || "—"}
                </span>
              ) : (
                <span className="truncate text-zinc-400">
                  Klik teks di kolom Deskripsi AC untuk langsung menyalin • Klik Detail / klik 2× baris untuk AC/AM, PIC HO, Aksi Flow Node &amp; Fokus Data • Auto-Save aktif
                </span>
              )}
            </div>
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#00529B]" />
            <p className="text-sm font-bold text-zinc-600">
              Memuat data pengajuan AC/AM...
            </p>
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <Inbox className="mx-auto h-10 w-10 text-zinc-300" />
            <p className="mt-2 text-base font-black text-zinc-900">
              Belum ada pengajuan atau input AC/AM pada filter ini
            </p>
            <p className="mt-1 text-xs font-semibold text-zinc-500">
              Setiap input dari TemPad-SAPA AC/AM otomatis masuk ke halaman ini secara real-time.
            </p>
          </div>
        ) : displayMode === "detail" ? (
          <SpecialRequestsDetailView
            items={items}
            workflowNodes={workflowNodes}
            statusDropdownChoices={statusDropdownChoices}
            groupingChoices={groupingChoices}
            savingRowIds={savingRowIds}
            savedRowIds={savedRowIds}
            rowErrors={rowErrors}
            kendalaDrafts={kendalaDrafts}
            copiedId={copiedId}
            copiedDescId={copiedDescId}
            onCopyShipment={handleCopyShipment}
            onCopyDescription={handleCopyDescription}
            onSubmitRowUpdate={submitRowUpdate}
            onKendalaChange={handleKendalaChange}
            onFlushKendalaSave={flushKendalaSave}
            onOpenPreviewProof={(it) => setPreviewProofItem(it)}
            onOpenReplyWa={(it) => openFeedbackModalForItem(it)}
            isFullMode={isFullMode}
          />
        ) : (
          <div
            className={`sheet-grid-container overflow-auto bg-white ${
              isFullMode ? "min-h-0 flex-1" : "max-h-[calc(100dvh-180px)]"
            }`}
          >
            <table
              style={{ width: totalTableWidth, tableLayout: "fixed" }}
              className="border-separate border-spacing-0 text-left text-xs"
            >
              <colgroup>
                <col style={{ width: 44 }} />
                {colOrder.map((id) => (
                  <col
                    key={id}
                    style={{ width: colWidths[id] ?? COL_MAP[id].width }}
                  />
                ))}
              </colgroup>

              <thead className="sticky top-0 z-20">
                {/* Baris Huruf Kolom A, B, C... */}
                <tr className="bg-zinc-100 text-center text-[11px] font-bold text-zinc-500 select-none">
                  <th className="sticky left-0 z-30 border-b border-r border-zinc-300 bg-zinc-200 py-1 text-[10px] font-black text-zinc-700">
                    #
                  </th>
                  {colOrder.map((colId, idx) => (
                    <th
                      key={`let-${colId}`}
                      draggable
                      onDragStart={() => setDraggingCol(colId)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (draggingCol && draggingCol !== colId) {
                          setDragOverCol(colId);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleColDrop(colId);
                      }}
                      onDragEnd={() => {
                        setDraggingCol(null);
                        setDragOverCol(null);
                      }}
                      className={`relative border-b border-r border-zinc-300 py-1 cursor-grab active:cursor-grabbing ${
                        dragOverCol === colId
                          ? "bg-[#FFD100] text-zinc-950"
                          : "bg-zinc-100 hover:bg-zinc-200"
                      }`}
                    >
                      <span className="inline-flex items-center gap-0.5">
                        <GripVertical className="h-3 w-3 opacity-40" />
                        {colLetter(idx)}
                      </span>
                      <div
                        role="separator"
                        onPointerDown={(e) => startColResize(e, colId)}
                        className="sheet-resizer"
                      />
                    </th>
                  ))}
                </tr>

                {/* Header Nama Kolom */}
                <tr className="bg-zinc-900 text-left text-[11px] font-black uppercase tracking-wide text-white">
                  <th className="sticky left-0 z-30 border-b-2 border-r border-zinc-700 bg-zinc-950 py-2 text-center">
                    1
                  </th>
                  {colOrder.map((colId) => (
                    <th
                      key={`hdr-${colId}`}
                      className={`relative border-b-2 border-r border-zinc-700 px-2.5 py-1.5 ${
                        colId === "status"
                          ? "bg-[#0F172A] text-[#FFD100]"
                          : colId === "alasan_ac" || colId === "deskripsi_ac"
                            ? "bg-[#003E78] text-white"
                            : "bg-zinc-900 text-white"
                      }`}
                    >
                      <span className="block truncate">
                        {COL_MAP[colId].label}
                      </span>
                      <div
                        role="separator"
                        onPointerDown={(e) => startColResize(e, colId)}
                        className="sheet-resizer"
                      />
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {items.map((item, rowIdx) => {
                  const rowNum = rowIdx + 2;
                  const kindMeta = kindBadgeInfo(item.request_kind);
                  const KindIcon = kindMeta.icon;
                  const isBusy = Boolean(savingRowIds[item.id]);
                  const isSaved = Boolean(savedRowIds[item.id]);
                  const rowErr = rowErrors[item.id];
                  const acReason = getAcReasonLabel(item);
                  const acDesc = getAcCleanDescription(item);

                  const rowBg = item.is_processed
                    ? "bg-emerald-50/30"
                    : item.is_yesterday
                      ? "bg-amber-50/40"
                      : rowIdx % 2 === 1
                        ? "bg-zinc-50/60"
                        : "bg-white";

                  return (
                    <tr
                      key={`${item.tanggal}-${item.id}`}
                      onDoubleClick={(e) => {
                        if (
                          (e.target as HTMLElement).closest(
                            "button, select, a, input"
                          )
                        ) {
                          return;
                        }
                        setInspectItemId(item.id);
                      }}
                      className={`h-9 ${rowBg} hover:bg-blue-50/50`}
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-b border-r border-zinc-300 bg-zinc-100 py-1 text-center text-[11px] font-bold text-zinc-500 select-none"
                      >
                        {rowNum}
                      </th>

                      {colOrder.map((colId, cIdx) => {
                        const coord = `${colLetter(cIdx)}${rowNum}`;
                        const active =
                          activeCell?.rowId === item.id &&
                          activeCell?.colId === colId;

                        const focusCell = (val: string) =>
                          setActiveCell({
                            rowId: item.id,
                            colId,
                            coord,
                            value: val,
                          });

                        let content: React.ReactNode = null;
                        switch (colId) {
                          case "jenis":
                            content = (
                              <div
                                className="flex items-center gap-1 overflow-hidden px-2 py-1"
                                onClick={() =>
                                  focusCell(
                                    `${kindMeta.label} • ${
                                      item.is_processed
                                        ? item.status
                                        : "Menunggu Proses"
                                    }`
                                  )
                                }
                              >
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-black leading-none ${kindMeta.cls}`}
                                >
                                  <KindIcon
                                    className="h-2.5 w-2.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{kindMeta.shortLabel}</span>
                                </span>
                                {item.is_yesterday && (
                                  <span
                                    title={`Data Kemarin (${item.tanggal})`}
                                    className="shrink-0 rounded border border-amber-500 bg-amber-100 px-1 py-0.5 text-[9px] font-black leading-none text-amber-950"
                                  >
                                    Kmrn
                                  </span>
                                )}
                              </div>
                            );
                            break;

                          case "shipment":
                            content = (
                              <div
                                className="flex items-center justify-between gap-1 px-2 py-1"
                                onClick={() => focusCell(item.shipment)}
                              >
                                <span
                                  title={item.shipment}
                                  className="truncate font-mono text-[11.5px] font-black text-zinc-900"
                                >
                                  {item.shipment}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCopyShipment(item);
                                  }}
                                  aria-label={`Salin ${item.shipment}`}
                                  title="Salin nomor shipment"
                                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-zinc-50 text-zinc-500 hover:border-zinc-900 hover:text-zinc-900 cursor-pointer"
                                >
                                  {copiedId === item.id ? (
                                    <Check
                                      className="h-2.5 w-2.5 text-emerald-700"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Copy
                                      className="h-2.5 w-2.5"
                                      aria-hidden="true"
                                    />
                                  )}
                                </button>
                              </div>
                            );
                            break;

                          case "konsumen":
                            content = (
                              <div
                                className="px-2 py-1"
                                onClick={() =>
                                  focusCell(item.nama_konsumen || "-")
                                }
                              >
                                <span
                                  title={item.nama_konsumen || "-"}
                                  className="block truncate text-[11.5px] font-bold text-zinc-800"
                                >
                                  {item.nama_konsumen || "-"}
                                </span>
                              </div>
                            );
                            break;

                          case "toko":
                            content = (
                              <div
                                className="flex items-center gap-1.5 overflow-hidden px-2 py-1"
                                onClick={() =>
                                  focusCell(
                                    `${item.kode_toko ?? ""} ${
                                      item.nama_toko ?? ""
                                    } (${item.cabang ?? "-"})`
                                  )
                                }
                              >
                                <span className="shrink-0 font-mono text-[11.5px] font-black text-[#00529B]">
                                  {item.kode_toko || "-"}
                                </span>
                                <span
                                  title={`${item.nama_toko || "-"} • ${
                                    item.cabang || "-"
                                  }`}
                                  className="truncate text-[11px] font-semibold text-zinc-700"
                                >
                                  {item.nama_toko || "-"}
                                </span>
                              </div>
                            );
                            break;

                          case "alasan_ac":
                            content = (
                              <div
                                className="px-2 py-1"
                                onClick={() =>
                                  focusCell(acReason || "Belum dipilih AC/AM")
                                }
                              >
                                {acReason ? (
                                  <span
                                    title={`Alasan dipilih AC/AM: ${acReason}`}
                                    className="inline-flex max-w-full items-center truncate rounded-md border border-blue-200 bg-blue-50/90 px-2 py-0.5 text-[11px] font-extrabold text-[#00529B]"
                                  >
                                    <span className="truncate">{acReason}</span>
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-medium text-zinc-400">
                                    —
                                  </span>
                                )}
                              </div>
                            );
                            break;

                          case "deskripsi_ac":
                            content = (
                              <div className="px-1.5 py-0.5">
                                {acDesc ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      focusCell(acDesc);
                                      handleCopyDescription(item, acDesc);
                                    }}
                                    title={`${acDesc}\n\n(Klik untuk langsung menyalin teks)`}
                                    aria-label={`Salin deskripsi AC untuk ${item.shipment}`}
                                    className={`group flex h-7 w-full items-center justify-between gap-1.5 rounded-md border px-2 text-left transition cursor-pointer ${
                                      copiedDescId === item.id
                                        ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                                        : "border-transparent bg-transparent text-zinc-800 hover:border-blue-300 hover:bg-blue-50/70"
                                    }`}
                                  >
                                    <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium">
                                      {acDesc}
                                    </span>
                                    {copiedDescId === item.id ? (
                                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-black text-white">
                                        <Check
                                          className="h-2.5 w-2.5"
                                          aria-hidden="true"
                                        />
                                        Tersalin
                                      </span>
                                    ) : (
                                      <Copy
                                        className="h-3 w-3 shrink-0 text-zinc-400 opacity-60 transition group-hover:text-[#00529B] group-hover:opacity-100"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                ) : (
                                  <span
                                    onClick={() => focusCell("-")}
                                    className="block px-2 text-[11px] italic text-zinc-400"
                                  >
                                    —
                                  </span>
                                )}
                              </div>
                            );
                            break;

                          case "bukti":
                            content = (
                              <div
                                className="px-1.5 py-0.5"
                                onClick={() =>
                                  focusCell(
                                    item.proof?.driveFileName ??
                                      "Bukti Otorisasi"
                                  )
                                }
                              >
                                <ProofPhotoCell
                                  compact
                                  shipment={item.shipment}
                                  kodeToko={item.kode_toko}
                                  proof={item.proof}
                                  onOpenPreview={() =>
                                    setPreviewProofItem(item)
                                  }
                                />
                              </div>
                            );
                            break;

                          case "status": {
                            const kindNodes = getActiveNodesForKind(
                              workflowNodes,
                              item.request_kind
                            );
                            const currentStatusLower = item.status
                              .trim()
                              .toLowerCase();
                            const matchedNode =
                              kindNodes.find(
                                (n) =>
                                  n.nextStatus.trim().toLowerCase() ===
                                    currentStatusLower ||
                                  n.actionLabel.trim().toLowerCase() ===
                                    currentStatusLower
                              ) ?? null;
                            const selectVal =
                              currentStatusLower === "belum" ||
                              !currentStatusLower
                                ? "__BELUM__"
                                : matchedNode
                                  ? `node:${matchedNode.id}`
                                  : `custom:${item.status}`;

                            content = (
                              <div
                                className="flex items-center gap-1 px-1.5 py-0.5"
                                onClick={() => focusCell(item.status)}
                              >
                                <select
                                  value={selectVal}
                                  disabled={isBusy}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    if (raw === "__BELUM__") {
                                      void submitRowUpdate(item, {
                                        action: "INLINE_EDIT",
                                        status: "Belum",
                                      });
                                    } else if (raw.startsWith("node:")) {
                                      void submitRowUpdate(item, {
                                        nodeId: raw.slice("node:".length),
                                      });
                                    } else if (raw.startsWith("custom:")) {
                                      void submitRowUpdate(item, {
                                        action: "INLINE_EDIT",
                                        status: raw.slice("custom:".length),
                                      });
                                    }
                                  }}
                                  aria-label={`Status Monitoring ${item.shipment}`}
                                  className={`h-7 min-w-0 flex-1 rounded-full border px-2 text-[11px] font-black focus:outline-none cursor-pointer ${getStatusMonitoringPillClasses(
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
                                    Belum
                                  </option>
                                  {selectVal.startsWith("custom:") && (
                                    <option
                                      value={selectVal}
                                      className="bg-white font-semibold text-zinc-900"
                                    >
                                      {item.status}
                                    </option>
                                  )}
                                  {kindNodes.map((node) => (
                                    <option
                                      key={node.id}
                                      value={`node:${node.id}`}
                                      className="bg-white font-semibold text-zinc-900"
                                    >
                                      {node.actionLabel}
                                    </option>
                                  ))}
                                </select>
                                {isBusy ? (
                                  <Loader2
                                    className="h-3.5 w-3.5 shrink-0 animate-spin text-[#00529B]"
                                    aria-hidden="true"
                                  />
                                ) : rowErr ? (
                                  <button
                                    type="button"
                                    title={rowErr}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void submitRowUpdate(item, {
                                        action: "INLINE_EDIT",
                                        status: item.status,
                                      });
                                    }}
                                    aria-label="Ulangi simpan"
                                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-red-400 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                                  >
                                    <RotateCcw
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                  </button>
                                ) : isSaved ? (
                                  <Check
                                    className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </div>
                            );
                            break;
                          }

                          case "waktu": {
                            const canReplyWa =
                              item.status.trim().toLowerCase() !== "belum" &&
                              Boolean(item.nama_ac?.trim() || item.nama_am?.trim());
                            content = (
                              <div className="flex items-center justify-between gap-1 px-1.5 py-0.5">
                                <span
                                  title={`${item.tanggal} • ${formatTimeWib(
                                    item.updated_at
                                  )} WIB`}
                                  className="whitespace-nowrap font-mono text-[10.5px] font-bold text-zinc-500"
                                >
                                  {formatShortTimeWib(item.updated_at)}
                                </span>
                                <div className="flex shrink-0 items-center gap-1">
                                  {canReplyWa && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openFeedbackModalForItem(item);
                                      }}
                                      title="Balas WA ke AC/AM (gabung banyak order)"
                                      className="inline-flex h-6 items-center gap-0.5 rounded-md border border-emerald-700 bg-emerald-50 px-1.5 text-[10px] font-black text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                                    >
                                      <MessageSquareShare className="h-2.5 w-2.5" />
                                      <span>WA</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setInspectItemId(item.id);
                                    }}
                                    title="Lihat Detail Order (AC/AM, PIC HO, Aksi Flow Node, Fokus Data)"
                                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 text-[10.5px] font-extrabold text-[#00529B] transition hover:border-[#00529B] hover:bg-blue-50 cursor-pointer"
                                  >
                                    <Eye
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                    <span>Detail</span>
                                  </button>
                                </div>
                              </div>
                            );
                            break;
                          }
                        }

                        return (
                          <td
                            key={colId}
                            className={`border-b border-r border-zinc-200 align-middle ${
                              active ? "sheet-cell-active" : ""
                            }`}
                          >
                            {content}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Detail Order (AC/AM, PIC HO, Aksi Proses PIC Flow Node, Fokus Data & Edit Catatan) */}
      {inspectItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Order ${inspectItem.shipment}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5 backdrop-blur-xs"
          onClick={() => setInspectItemId(null)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-slate-100 shadow-[6px_6px_0px_#18181B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-zinc-900 bg-zinc-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <p className="text-[10.5px] font-black uppercase tracking-wider text-[#FFD100]">
                  Detail Lengkap Order • AC/AM, PIC HO, Flow Node &amp; Fokus Data
                </p>
                <p className="truncate font-mono text-sm font-black">
                  {inspectItem.shipment} — {inspectItem.kode_toko || "-"}{" "}
                  {inspectItem.nama_toko || ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectItemId(null)}
                aria-label="Tutup detail order"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-white hover:bg-zinc-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              <SpecialRequestsDetailView
                embedded
                items={[inspectItem]}
                workflowNodes={workflowNodes}
                statusDropdownChoices={statusDropdownChoices}
                groupingChoices={groupingChoices}
                savingRowIds={savingRowIds}
                savedRowIds={savedRowIds}
                rowErrors={rowErrors}
                kendalaDrafts={kendalaDrafts}
                copiedId={copiedId}
                copiedDescId={copiedDescId}
                onCopyShipment={handleCopyShipment}
                onCopyDescription={handleCopyDescription}
                onSubmitRowUpdate={submitRowUpdate}
                onKendalaChange={handleKendalaChange}
                onFlushKendalaSave={flushKendalaSave}
                onOpenPreviewProof={(it) => setPreviewProofItem(it)}
                onOpenReplyWa={(it) => {
                  setInspectItemId(null);
                  openFeedbackModalForItem(it);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Foto Bukti (Bisa Drag & Drop + Unduh Cepat) */}
      {previewProofItem?.proof && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Bukti Foto ${previewProofItem.shipment}`}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewProofItem(null)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[6px_6px_0px_#18181B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-zinc-900 bg-zinc-900 px-4 py-3 text-white">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-[#FFD100]">
                  Bukti Foto Google Drive • Seret Gambar / Unduh Cepat
                </p>
                <p className="font-mono text-sm font-black">
                  {previewProofItem.shipment} —{" "}
                  {previewProofItem.kode_toko || "-"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProofItem(null)}
                aria-label="Tutup pratinjau"
                className="rounded-lg bg-zinc-800 p-1.5 text-white hover:bg-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4">
              {previewProofItem.proof.imageProxyUrl && (
                <div className="relative overflow-hidden rounded-xl border-2 border-zinc-900 bg-zinc-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewProofItem.proof.imageProxyUrl}
                    alt={`Bukti ${previewProofItem.shipment}`}
                    draggable
                    onDragStart={(e) =>
                      startProofImageDrag(
                        e,
                        previewProofItem.proof!.imageProxyUrl!,
                        buildProofDownloadFilename(
                          previewProofItem.shipment,
                          previewProofItem.kode_toko,
                          previewProofItem.proof!.driveFileName
                        )
                      )
                    }
                    className="mx-auto max-h-[60vh] w-auto cursor-grab object-contain active:cursor-grabbing"
                  />
                  <div className="border-t border-zinc-200 bg-white px-3 py-1.5 text-center text-[11px] font-bold text-zinc-600">
                    <GripHorizontal className="mr-1 inline h-3.5 w-3.5" />
                    Tip: Anda dapat langsung menyeret (Drag &amp; Drop) foto di atas ke Desktop, Folder, atau aplikasi chat lain.
                  </div>
                </div>
              )}

              <div className="grid gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs">
                {previewProofItem.proof.drivePrimaryPath && (
                  <p className="break-all font-mono text-[11px] font-bold text-zinc-800">
                    <span className="text-zinc-500">Folder Utama:</span>{" "}
                    {previewProofItem.proof.drivePrimaryPath}
                  </p>
                )}
                {previewProofItem.proof.driveShortcutPaths.length > 0 && (
                  <div className="space-y-0.5">
                    <p className="inline-flex items-center gap-1 text-[11px] font-black text-zinc-700">
                      <FolderTree className="h-3.5 w-3.5 text-[#00529B]" />
                      Pintasan Otomatis ({previewProofItem.proof.driveShortcutPaths.length}):
                    </p>
                    <ul className="list-disc space-y-0.5 pl-4 font-mono text-[10.5px] text-zinc-600">
                      {previewProofItem.proof.driveShortcutPaths.map((sc) => (
                        <li key={sc}>{sc}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {previewProofItem.proof.approvedWithoutImage && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-50 px-2.5 py-1 text-xs font-black text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>
                        Disetujui: {previewProofItem.proof.approvedBy || "AC/AM"}
                      </span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {previewProofItem.proof.imageProxyUrl && (
                    <a
                      href={`${previewProofItem.proof.imageProxyUrl}?download=1&filename=${encodeURIComponent(
                        buildProofDownloadFilename(
                          previewProofItem.shipment,
                          previewProofItem.kode_toko,
                          previewProofItem.proof.driveFileName
                        )
                      )}`}
                      download={buildProofDownloadFilename(
                        previewProofItem.shipment,
                        previewProofItem.kode_toko,
                        previewProofItem.proof.driveFileName
                      )}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-emerald-600 px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh Foto</span>
                    </a>
                  )}
                  {previewProofItem.proof.driveWebViewLink && (
                    <a
                      href={previewProofItem.proof.driveWebViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#00529B] px-3 text-xs font-black text-white hover:bg-blue-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Buka di Google Drive</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <AcFeedbackBatchModal
        open={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        items={items}
        workflowNodes={workflowNodes}
        tanggal={tanggal}
        picName={user.nama}
        initialRecipientKey={feedbackTarget.key}
        initialRecipientRole={feedbackTarget.role}
        onContactUpdated={() => void fetchData({ silent: true, fresh: true })}
      />
    </main>
  );
}
