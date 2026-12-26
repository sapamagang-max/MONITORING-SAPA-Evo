"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FileSpreadsheet,
  Loader2,
  Maximize2,
  MessageCircle,
  Minimize2,
  Pencil,
  Phone,
  Save,
  Store,
  Table2,
  Users,
  X,
} from "lucide-react";
import { ColumnLayoutDrawer } from "@/components/dashboard/column-layout-drawer";
import {
  FilterBar,
  type DashboardFilters,
} from "@/components/dashboard/filter-bar";
import {
  GroupDetailModal,
  type SelectedGroupTarget,
} from "@/components/dashboard/group-detail-modal";
import {
  MonitoringSpreadsheet,
  type HoInlineTicketDraft,
} from "@/components/dashboard/monitoring-spreadsheet";
import { PicRecapBar } from "@/components/dashboard/pic-recap-bar";
import { TempadResponsesModal } from "@/components/dashboard/tempad-responses-modal";
import { TicketEditDrawer } from "@/components/dashboard/ticket-edit-drawer";
import {
  WaChatModal,
  type ContactPhoneUpdatedPayload,
  type WaChatTarget,
} from "@/components/dashboard/wa-chat-modal";
import { AlertBanner } from "@/components/ui/alert-banner";
import { getEffectiveSlaDisplay, isDaySlaLabel } from "@/lib/day-sla";
import { Badge } from "@/components/ui/badge";
import { InfoPopup } from "@/components/ui/info-popup";
import type { FriendlyError } from "@/lib/error-messages";
import { HELP_CONTENT } from "@/lib/help-content";
import {
  HO_SHEET_COLUMN_MAP,
  readLocalHoSheetLayout,
  saveLocalHoSheetLayout,
  type HoSheetColumnId,
  type HoSheetLayoutPrefs,
} from "@/lib/monitoring-sheet-layout";
import {
  formatJamRange,
  formatTanggalIndo,
  getTodayDateWIB,
  shiftDateWIB,
} from "@/lib/utils";
import type {
  AcRecapRow,
  InitialDashboardData,
  MonitoringFacets,
  MonitoringTicket,
  PicPreferences,
  PicRecapItem,
  StoreRecapRow,
} from "@/types/database";

type MonitoringViewMode = "ac" | "store" | "shipment";

interface MonitoringDashboardProps {
  initialData: InitialDashboardData;
  initialPicFilter?: string;
  initialSlaFilter?: string;
  initialSearchQuery?: string;
  initialViewMode?: MonitoringViewMode;
  initialPageSize?: number;
  initialPreferences?: PicPreferences | null;
  picDisplayName?: string;
  picOfficePhone?: string | null;
  picSignature?: string | null;
  forbiddenNotice?: boolean;
  userId?: string;
  userName: string;
}

const EMPTY_FACETS: MonitoringFacets = {
  regions: [],
  branches: [],
  ams: [],
  acs: [],
  shipDates: [],
  orderTypes: [],
  statusOrderPusat: [],
  jams: [],
  statuses: [],
  pics: [],
};

function getSlaBadgeVariant(
  sla: string | null
): "danger" | "warning" | "neutral" {
  if (!sla) return "neutral";
  if (isDaySlaLabel(sla) || sla.startsWith("7.") || sla.startsWith("6.")) {
    return "danger";
  }
  if (sla.startsWith("4.") || sla.startsWith("5.")) return "warning";
  return "neutral";
}

function formatWibClock(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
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

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function MonitoringDashboard({
  initialData,
  initialPicFilter = "ALL",
  initialSlaFilter = "ALL",
  initialSearchQuery = "",
  initialViewMode = "shipment",
  initialPageSize = 50,
  initialPreferences = null,
  picDisplayName,
  picOfficePhone = null,
  picSignature = null,
  forbiddenNotice = false,
  userId,
  userName,
}: MonitoringDashboardProps) {
  const todayWib = initialData.tanggal || getTodayDateWIB();

  const [viewMode, setViewMode] = useState<MonitoringViewMode>(initialViewMode);
  const [filters, setFilters] = useState<DashboardFilters>({
    tanggal: todayWib,
    includeYesterday: false,
    dateMode: "SINGLE",
    dateFrom: shiftDateWIB(todayWib, -3),
    dateTo: todayWib,
    tipe: "ALL",
    jam: "ALL",
    sla: initialSlaFilter,
    status: "ALL",
    pic: initialPicFilter,
    region: "ALL",
    cabang: "ALL",
    namaAm: "ALL",
    namaAc: "ALL",
    shipDate: "ALL",
    orderType: "ALL",
    statusPusat: "ALL",
    source: "ALL",
    q: initialSearchQuery,
  });

  const [sortBy, setSortBy] = useState<string>("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<25 | 50 | 100>(
    initialPageSize === 100 ? 100 : initialPageSize === 25 ? 25 : 50
  );
  const [hideSampaiTujuan, setHideSampaiTujuan] = useState(false);
  const [isFullMode, setIsFullMode] = useState(false);
  const [fullWorkbookHeight, setFullWorkbookHeight] = useState<number | null>(
    null
  );
  const workbookRef = useRef<HTMLDivElement | null>(null);

  // Tata letak kolom spreadsheet per PIC (tersimpan di localStorage + profil database)
  const [layoutPrefs, setLayoutPrefs] = useState<HoSheetLayoutPrefs>(() =>
    readLocalHoSheetLayout(userId, initialPreferences?.monitoring_sheet_layout)
  );
  const [showColumnDrawer, setShowColumnDrawer] = useState(false);
  const [layoutSyncStatus, setLayoutSyncStatus] = useState<
    "idle" | "saving" | "saved"
  >("idle");
  const prefSaveTimerRef = useRef<number | null>(null);
  const basePrefsRef = useRef<PicPreferences>(initialPreferences ?? {});

  // Data state
  const [tickets, setTickets] = useState<MonitoringTicket[]>(
    initialData.tickets
  );
  const [acRows, setAcRows] = useState<AcRecapRow[]>([]);
  const [storeRows, setStoreRows] = useState<StoreRecapRow[]>([]);
  const [recap, setRecap] = useState<PicRecapItem[]>(initialData.recap);
  const [facets, setFacets] = useState<MonitoringFacets>(EMPTY_FACETS);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [totalCount, setTotalCount] = useState<number>(initialData.totalCount);
  const [totalPages, setTotalPages] = useState<number>(initialData.totalPages);
  const [latestAvailableDate, setLatestAvailableDate] = useState<string | null>(
    null
  );
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>("");
  const [sseConnected, setSseConnected] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Modals & Drawers
  const [selectedGroup, setSelectedGroup] =
    useState<SelectedGroupTarget | null>(null);
  const [groupRefreshTrigger, setGroupRefreshTrigger] = useState(0);
  const [drawerQueue, setDrawerQueue] = useState<{
    tickets: MonitoringTicket[];
    index: number;
  } | null>(null);
  const [waChatTarget, setWaChatTarget] = useState<WaChatTarget | null>(null);
  const [showTempadResponsesModal, setShowTempadResponsesModal] =
    useState(false);
  const [liveSheetsUrl, setLiveSheetsUrl] = useState<string | null>(null);
  const [openingSheets, setOpeningSheets] = useState(false);
  const [editingAcKey, setEditingAcKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/integrations/sheets/status", { cache: "no-cache" })
      .then((r) => r.json())
      .then((data) => {
        if (active && data?.ok && data?.sheets?.spreadsheetUrl) {
          setLiveSheetsUrl(String(data.sheets.spreadsheetUrl));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleOpenLiveSheets() {
    if (liveSheetsUrl) {
      window.open(liveSheetsUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setOpeningSheets(true);
    try {
      const res = await fetch("/api/integrations/sheets/sync-now", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        showToast(
          data?.error?.reason ||
            data?.error?.title ||
            "Google Sheets Live belum siap. Cek panduan Google Sheets API."
        );
        return;
      }
      const url = data?.sheets?.spreadsheetUrl;
      if (url) {
        setLiveSheetsUrl(String(url));
        showToast("Google Sheets Live (2 Hari) siap! Membuka tab baru...");
        window.open(String(url), "_blank", "noopener,noreferrer");
      }
    } catch {
      showToast("Gagal menghubungi server saat membuka Google Sheets Live.");
    } finally {
      setOpeningSheets(false);
    }
  }
  const [acPhoneDraft, setAcPhoneDraft] = useState("");
  const [savingAcPhone, setSavingAcPhone] = useState(false);
  const [contactedAcs, setContactedAcs] = useState<
    Record<string, { at: string; by: string; count: number; fromDb?: boolean }>
  >({});

  const abortRef = useRef<AbortController | null>(null);

  const fetchWaContactSummary = useCallback(async (targetDate: string) => {
    const localKey = `ho:wa_contacted_ac_v2:${targetDate}`;
    const localMap: Record<
      string,
      { at: string; by: string; count: number; fromDb?: boolean }
    > = {};
    try {
      const raw = window.localStorage.getItem(localKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<
          string,
          { at: string; by: string; count?: number }
        >;
        if (parsed && typeof parsed === "object") {
          for (const [k, v] of Object.entries(parsed)) {
            if (v && typeof v.at === "string") {
              localMap[k] = {
                at: v.at,
                by: v.by || "",
                count: typeof v.count === "number" && v.count > 0 ? v.count : 1,
                fromDb: false,
              };
            }
          }
        }
      }
    } catch {
      // ignore storage error
    }

    try {
      const res = await fetch(
        `/api/wa/contact-summary?tanggal=${encodeURIComponent(targetDate)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          byTarget?: Record<
            string,
            { count?: number; lastConfirmedAt?: string | null; pics?: string[] }
          >;
        };
        if (data.ok && data.byTarget) {
          const merged = { ...localMap };
          for (const [rawKey, info] of Object.entries(data.byTarget)) {
            if (!rawKey.startsWith("AC|")) continue;
            const parts = rawKey.split("|");
            const normKey =
              parts.length >= 3
                ? `${parts[1].trim().toUpperCase()}|${parts.slice(2).join("|").trim().toUpperCase()}`
                : `|${parts.slice(1).join("|").trim().toUpperCase()}`;
            const count = Number(info.count ?? 0);
            if (count <= 0) continue;
            const atWib = info.lastConfirmedAt
              ? new Intl.DateTimeFormat("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Asia/Jakarta",
                }).format(new Date(info.lastConfirmedAt))
              : "";
            const byPic =
              Array.isArray(info.pics) && info.pics.length > 0
                ? info.pics.join(", ")
                : "";
            merged[normKey] = {
              at: atWib || merged[normKey]?.at || "",
              by: byPic || merged[normKey]?.by || "",
              count,
              fromDb: true,
            };
          }
          setContactedAcs(merged);
          return;
        }
      }
    } catch {
      // fallback ke localMap jika offline sebentar
    }

    setContactedAcs(localMap);
  }, []);

  // Muat status AC yang sudah dihubungi per tanggal dari DB + localStorage
  useEffect(() => {
    void fetchWaContactSummary(filters.tanggal);
  }, [filters.tanggal, fetchWaContactSummary]);

  const getAcContactedInfo = useCallback(
    (cabang: string, namaAc: string) => {
      const cleanCab = cabang.trim().toUpperCase();
      const cleanAc = namaAc.trim().replace(/\s+/g, " ").toUpperCase();
      if (!cleanAc) return null;
      return (
        contactedAcs[`${cleanCab}|${cleanAc}`] ??
        contactedAcs[`|${cleanAc}`] ??
        null
      );
    },
    [contactedAcs]
  );

  const markAcContacted = useCallback(
    (cabang: string, namaAc: string, toggleOffIfExists = false) => {
      const cleanCab = cabang.trim().toUpperCase();
      const cleanAc = namaAc.trim().replace(/\s+/g, " ").toUpperCase();
      if (!cleanAc) return;
      const acKey = `${cleanCab}|${cleanAc}`;
      const nowWib = new Intl.DateTimeFormat("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }).format(new Date());

      setContactedAcs((prev) => {
        const next = { ...prev };
        if (toggleOffIfExists && next[acKey]) {
          delete next[acKey];
        } else {
          const prevCount = next[acKey]?.count ?? 0;
          next[acKey] = {
            at: nowWib,
            by: picDisplayName || userName,
            count: prevCount + 1,
            fromDb: next[acKey]?.fromDb,
          };
        }
        try {
          window.localStorage.setItem(
            `ho:wa_contacted_ac_v2:${filters.tanggal}`,
            JSON.stringify(next)
          );
        } catch {
          // ignore storage error
        }
        return next;
      });
    },
    [filters.tanggal, picDisplayName, userName]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  const applyContactPhoneLocally = useCallback(
    (payload: ContactPhoneUpdatedPayload) => {
      const targetCab = payload.cabang.trim().toUpperCase();
      const targetAc = payload.namaAc.trim().toUpperCase();
      const targetAm = (payload.namaAm ?? "").trim().toUpperCase();
      const targetToko = (payload.kodeToko ?? "").trim().toUpperCase();

      setTickets((prev) =>
        prev.map((row) => {
          const rowCab = (row.cabang ?? "").trim().toUpperCase();
          if (targetCab && rowCab !== targetCab) return row;

          if (payload.scope === "ac") {
            if ((row.nama_ac ?? "").trim().toUpperCase() === targetAc) {
              return { ...row, no_ac: payload.phone };
            }
          } else if (payload.scope === "am") {
            if (targetAm && (row.nama_am ?? "").trim().toUpperCase() === targetAm) {
              return { ...row, no_am: payload.phone };
            }
          } else if (payload.scope === "toko") {
            if (
              targetToko &&
              (row.kode_toko ?? "").trim().toUpperCase() === targetToko
            ) {
              return { ...row, no_toko: payload.phone };
            }
          }
          return row;
        })
      );

      if (payload.scope === "ac") {
        setAcRows((prev) =>
          prev.map((row) =>
            row.cabang.trim().toUpperCase() === targetCab &&
            row.nama_ac.trim().toUpperCase() === targetAc
              ? { ...row, no_ac: payload.phone }
              : row
          )
        );
      }

      setSelectedGroup((prev) => {
        if (!prev) return prev;
        const prevCab = prev.cabang.trim().toUpperCase();
        if (targetCab && prevCab !== targetCab) return prev;
        if (
          payload.scope === "ac" &&
          (prev.nama_ac ?? "").trim().toUpperCase() === targetAc
        ) {
          return { ...prev, no_ac: payload.phone };
        }
        if (
          payload.scope === "am" &&
          targetAm &&
          (prev.nama_am ?? "").trim().toUpperCase() === targetAm
        ) {
          return { ...prev, no_am: payload.phone };
        }
        return prev;
      });

      setWaChatTarget((prev) => {
        if (!prev) return prev;
        const prevCab = prev.cabang.trim().toUpperCase();
        if (targetCab && prevCab !== targetCab) return prev;
        if (
          payload.scope === "ac" &&
          prev.namaAc.trim().toUpperCase() === targetAc
        ) {
          return { ...prev, noAc: payload.phone };
        }
        if (
          payload.scope === "am" &&
          targetAm &&
          (prev.namaAm ?? "").trim().toUpperCase() === targetAm
        ) {
          return { ...prev, noAm: payload.phone };
        }
        if (
          payload.scope === "toko" &&
          targetToko &&
          (prev.kodeToko ?? "").trim().toUpperCase() === targetToko
        ) {
          return { ...prev, noToko: payload.phone };
        }
        return prev;
      });

      setGroupRefreshTrigger((n) => n + 1);
    },
    []
  );

  async function handleSaveInlineAcPhone(row: AcRecapRow) {
    const cleaned = acPhoneDraft.trim();
    const digits = cleaned.replace(/\D/g, "");
    if (digits.length < 8) {
      showToast("Nomor WhatsApp AC minimal 8 digit angka.");
      return;
    }

    setSavingAcPhone(true);
    try {
      const res = await fetch("/api/contacts/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "ac",
          cabang: row.cabang,
          namaAc: row.nama_ac,
          phone: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        showToast(data?.error?.reason || "Gagal memperbarui nomor AC.");
        return;
      }

      const savedPhone = String(data.phone ?? cleaned);
      applyContactPhoneLocally({
        scope: "ac",
        cabang: row.cabang,
        namaAc: row.nama_ac,
        namaAm: null,
        kodeToko: null,
        phone: savedPhone,
        updatedBy: String(data.updatedBy ?? userName),
        updatedStoresCount: Number(data.updatedStoresCount ?? 0),
        updatedTicketsCount: Number(data.updatedTicketsCount ?? 0),
      });
      setEditingAcKey(null);
      showToast(
        `No. AC ${row.nama_ac} disimpan permanen (${savedPhone}) untuk semua hari & PIC!`
      );
    } catch {
      showToast("Koneksi terputus saat menyimpan nomor AC.");
    } finally {
      setSavingAcPhone(false);
    }
  }

  // Simpan perubahan layout kolom secara instan ke localStorage + sync ke profil database PIC (debounced)
  const updateLayoutPrefs = useCallback(
    (updater: (prev: HoSheetLayoutPrefs) => HoSheetLayoutPrefs) => {
      setLayoutPrefs((prev) => {
        const next = updater(prev);
        saveLocalHoSheetLayout(next, userId);

        if (prefSaveTimerRef.current) {
          window.clearTimeout(prefSaveTimerRef.current);
        }
        setLayoutSyncStatus("saving");
        prefSaveTimerRef.current = window.setTimeout(() => {
          const mergedPrefs: PicPreferences = {
            ...basePrefsRef.current,
            monitoring_sheet_layout: next as unknown as Record<string, unknown>,
          };
          basePrefsRef.current = mergedPrefs;
          fetch("/api/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ preferensi: mergedPrefs }),
          })
            .then((res) => {
              if (res.ok) setLayoutSyncStatus("saved");
              else setLayoutSyncStatus("idle");
            })
            .catch(() => setLayoutSyncStatus("idle"));
        }, 900);

        return next;
      });
    },
    [userId]
  );

  useEffect(() => {
    return () => {
      if (prefSaveTimerRef.current) {
        window.clearTimeout(prefSaveTimerRef.current);
      }
    };
  }, []);

  const buildQueryParams = useCallback(
    (opts?: { fresh?: boolean }) => {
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

      if (filters.tipe !== "ALL") params.set("tipe", filters.tipe);
      if (filters.jam !== "ALL") params.set("jam", filters.jam);
      if (filters.sla !== "ALL") params.set("sla", filters.sla);
      if (filters.status !== "ALL") params.set("status", filters.status);
      if (filters.pic !== "ALL") params.set("pic", filters.pic);
      if (filters.region !== "ALL") params.set("region", filters.region);
      if (filters.cabang !== "ALL") params.set("cabang", filters.cabang);
      if (filters.namaAm !== "ALL") params.set("namaAm", filters.namaAm);
      if (filters.namaAc !== "ALL") params.set("namaAc", filters.namaAc);
      if (filters.shipDate !== "ALL") params.set("shipDate", filters.shipDate);
      if (filters.orderType !== "ALL")
        params.set("orderType", filters.orderType);
      if (filters.statusPusat !== "ALL")
        params.set("statusPusat", filters.statusPusat);
      if (filters.source !== "ALL") params.set("source", filters.source);
      if (filters.q.trim()) params.set("q", filters.q.trim());
      if (hideSampaiTujuan) params.set("hideSampaiTujuan", "1");
      if (sortBy) {
        params.set("sortBy", sortBy);
        params.set("sortDir", sortDir);
      }
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      if (opts?.fresh) params.set("fresh", "1");
      return params;
    },
    [filters, hideSampaiTujuan, sortBy, sortDir, page, pageSize]
  );

  const fetchData = useCallback(
    async (opts?: { silent?: boolean; fresh?: boolean }) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (opts?.silent) setRefreshing(true);
      else setLoading(true);

      try {
        const params = buildQueryParams({ fresh: opts?.fresh });
        const endpoint =
          viewMode === "shipment"
            ? `/api/tickets?${params.toString()}`
            : `/api/monitoring/grouped?mode=${viewMode}&${params.toString()}`;

        const res = await fetch(endpoint, {
          cache: "no-cache",
          signal: ctrl.signal,
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(
            data?.error?.reason ||
              data?.error?.title ||
              "Gagal memuat data monitoring."
          );
        }

        if (viewMode === "shipment") {
          setTickets(Array.isArray(data.tickets) ? data.tickets : []);
        } else if (viewMode === "ac") {
          setAcRows(Array.isArray(data.rows) ? data.rows : []);
        } else {
          setStoreRows(Array.isArray(data.rows) ? data.rows : []);
        }

        setRecap(Array.isArray(data.recap) ? data.recap : []);
        if (data.facets) setFacets(data.facets);
        if (Array.isArray(data.availableDates)) {
          setAvailableDates(data.availableDates);
        }
        setTotalCount(Number(data.totalCount ?? 0));
        setTotalPages(Math.max(1, Number(data.totalPages ?? 1)));
        setLatestAvailableDate(data.latestAvailableDate ?? null);
        setLastUpdatedLabel(formatWibClock(data.lastUpdatedAt ?? null));
        setError(null);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError({
          title: "Gagal Memuat Monitoring",
          reason:
            err instanceof Error
              ? err.message
              : "Tidak dapat memuat data dari server.",
          action: "Tekan tombol refresh untuk mencoba ulang.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildQueryParams, viewMode]
  );

  // Trigger fetch saat filter/tab/sort/page berubah (debounce ringan untuk ketik pencarian)
  useEffect(() => {
    const delay = filters.q.trim() ? 180 : 40;
    const id = window.setTimeout(() => {
      void fetchData({ silent: tickets.length > 0 || acRows.length > 0 });
    }, delay);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchData]);

  // Real-time Server-Sent Events (SSE) terpusat dari HoAppShell — Zero Polling + Debounce!
  useEffect(() => {
    const syncSseInit = window.setTimeout(() => setSseConnected(true), 500);
    let sseDebounce: number | null = null;
    function onSseStatus(ev: Event) {
      const custom = ev as CustomEvent<boolean>;
      setSseConnected(Boolean(custom.detail));
    }
    function onSseUpdate() {
      setSseConnected(true);
      if (document.visibilityState !== "visible") return;
      if (sseDebounce !== null) {
        window.clearTimeout(sseDebounce);
      }
      sseDebounce = window.setTimeout(() => {
        sseDebounce = null;
        if (document.visibilityState === "visible") {
          void fetchData({ silent: true, fresh: false });
          setGroupRefreshTrigger((n) => n + 1);
        }
      }, 350);
    }
    window.addEventListener("sapa:sse-status", onSseStatus);
    window.addEventListener("sapa:sse-update", onSseUpdate);
    return () => {
      window.clearTimeout(syncSseInit);
      if (sseDebounce !== null) {
        window.clearTimeout(sseDebounce);
      }
      window.removeEventListener("sapa:sse-status", onSseStatus);
      window.removeEventListener("sapa:sse-update", onSseUpdate);
    };
  }, [fetchData]);

  // Hitung tinggi pas layar saat Mode Full aktif + Escape untuk keluar
  useEffect(() => {
    if (!isFullMode) return;

    function measureHeight() {
      const el = workbookRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      const available = Math.max(380, Math.floor(window.innerHeight - top - 14));
      setFullWorkbookHeight(available);
    }

    const rafId = window.requestAnimationFrame(measureHeight);
    window.addEventListener("resize", measureHeight);

    function handleEsc(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !showColumnDrawer &&
        !selectedGroup &&
        !drawerQueue &&
        !waChatTarget &&
        !showTempadResponsesModal
      ) {
        setIsFullMode(false);
      }
    }
    window.addEventListener("keydown", handleEsc);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", measureHeight);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [
    isFullMode,
    showColumnDrawer,
    selectedGroup,
    drawerQueue,
    waChatTarget,
    showTempadResponsesModal,
  ]);

  function handleFiltersChange(patch: Partial<DashboardFilters>) {
    setPage(1);
    setFilters((prev) => ({ ...prev, ...patch }));
  }

  function handleResetFilters() {
    setPage(1);
    setSortBy("");
    setSortDir("asc");
    setFilters({
      tanggal: todayWib,
      includeYesterday: false,
      dateMode: "SINGLE",
      dateFrom: shiftDateWIB(todayWib, -3),
      dateTo: todayWib,
      tipe: "ALL",
      jam: "ALL",
      sla: "ALL",
      status: "ALL",
      pic: "ALL",
      region: "ALL",
      cabang: "ALL",
      namaAm: "ALL",
      namaAc: "ALL",
      shipDate: "ALL",
      orderType: "ALL",
      statusPusat: "ALL",
      source: "ALL",
      q: "",
    });
  }

  function handleSortChange(colId: HoSheetColumnId) {
    setPage(1);
    if (sortBy === colId) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(colId);
      setSortDir("asc");
    }
  }

  // Inline Save langsung dari cell Spreadsheet
  async function handleSaveInlineTicket(
    ticket: MonitoringTicket,
    draft: HoInlineTicketDraft
  ) {
    const parsedPersonil =
      draft.jumlah_personil.trim() === ""
        ? null
        : Number(draft.jumlah_personil);

    const res = await fetch(`/api/tickets/${ticket.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: draft.status,
        kondisi_motor: draft.kondisi_motor || null,
        jumlah_personil:
          parsedPersonil !== null && Number.isFinite(parsedPersonil)
            ? parsedPersonil
            : null,
        nama_pejabat: ticket.nama_pejabat ?? null,
        kendala: draft.kendala.trim() || null,
        grouping: draft.grouping || null,
        status_konfirmasi_toko: draft.status_konfirmasi_toko || null,
        input_pusat_bantuan: draft.input_pusat_bantuan || null,
        kategori_pusat_bantuan: draft.kategori_pusat_bantuan || null,
        input_admin_tools: draft.input_admin_tools || null,
        gli: draft.gli,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.ticket) {
      throw new Error(
        data?.error?.reason || data?.error?.title || "Gagal menyimpan baris."
      );
    }

    const updated = data.ticket as MonitoringTicket;
    setTickets((prev) =>
      prev.map((row) =>
        row.id === updated.id ||
        (row.tanggal === updated.tanggal &&
          row.tipe === updated.tipe &&
          row.shipment === updated.shipment)
          ? { ...row, ...updated }
          : row
      )
    );
  }

  function handleExportCsv() {
    const hiddenSet = new Set(layoutPrefs.hidden);
    const cols = layoutPrefs.order.filter(
      (id) => !hiddenSet.has(id) && id !== "aksi"
    );
    const headers = cols.map((id) => HO_SHEET_COLUMN_MAP[id].label);
    const rows = tickets.map((t) =>
      cols.map((colId) => {
        switch (colId) {
          case "tanggal":
            return t.tanggal;
          case "kode_toko":
            return t.kode_toko ?? "";
          case "nama_toko":
            return t.nama_toko ?? "";
          case "shipment":
            return t.shipment;
          case "nama_konsumen":
            return t.nama_konsumen ?? "";
          case "cabang":
            return t.cabang ?? "";
          case "region":
            return t.region ?? "";
          case "tipe":
            return t.tipe;
          case "jam":
            return formatJamRange(t.first_jam, t.last_jam, t.jam);
          case "sla":
            return getEffectiveSlaDisplay(t).label;
          case "nama_ac":
            return t.nama_ac ?? "";
          case "nama_am":
            return t.nama_am ?? "";
          case "pic":
            return t.pic ?? "";
          case "status":
            return t.status;
          case "grouping":
            return t.grouping ?? "";
          case "kendala":
            return t.kendala ?? "";
          case "kondisi_motor":
            return t.kondisi_motor ?? "";
          case "jumlah_personil":
            return typeof t.jumlah_personil === "number"
              ? String(t.jumlah_personil)
              : "";
          case "status_konfirmasi_toko":
            return t.status_konfirmasi_toko ?? "";
          case "input_pusat_bantuan":
            return t.input_pusat_bantuan ?? "";
          case "kategori_pusat_bantuan":
            return t.kategori_pusat_bantuan ?? "";
          case "input_admin_tools":
            return t.input_admin_tools ?? "";
          case "gli":
            return t.gli ? "YA" : "TIDAK";
          case "status_order_pusat":
            return t.status_order_pusat ?? "";
          case "ship_date":
            return t.ship_date ?? "";
          case "order_type":
            return t.order_type ?? "";
          case "updated_by":
            return t.updated_by ?? "";
          default:
            return "";
        }
      })
    );

    const csv = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) => r.map(escapeCsvCell).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Monitoring_SAPA_${filters.tanggal}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV diunduh sesuai susunan kolom Anda.");
  }

  const visibleColCount = layoutPrefs.order.length - layoutPrefs.hidden.length;
  const activeDrawerTicket = drawerQueue
    ? drawerQueue.tickets[drawerQueue.index] ?? null
    : null;
  const tempadResponseCount = useMemo(
    () =>
      (facets.sourceCounts ?? []).find((item) => item.value === "TEMPAD")?.count ??
      0,
    [facets.sourceCounts]
  );

  const dateSummaryLabel = useMemo(() => {
    if (filters.dateMode === "RANGE") {
      return `Rentang ${filters.dateFrom} s/d ${filters.dateTo}`;
    }
    if (filters.includeYesterday) {
      return `${formatTanggalIndo(filters.tanggal)} + Kemarin`;
    }
    return formatTanggalIndo(filters.tanggal);
  }, [filters.dateMode, filters.dateFrom, filters.dateTo, filters.tanggal, filters.includeYesterday]);

  return (
    <div className={isFullMode ? "space-y-0" : "space-y-4"}>
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border-2 border-zinc-900 bg-emerald-700 px-4 py-2.5 text-xs font-black text-white shadow-[3px_3px_0px_#18181B]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {!isFullMode && (
        <>
          {forbiddenNotice && (
            <AlertBanner
              variant="warning"
              title="Menu Panel Admin Khusus Super Admin"
              actionHint="Gunakan spreadsheet monitoring ini untuk memproses antrean pesanan Anda."
            />
          )}

          {/* Header Ringkas */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-black uppercase tracking-tight text-zinc-900 sm:text-xl">
                Monitoring Spreadsheet SAPA
              </h1>
              <Badge variant="neutral">{dateSummaryLabel}</Badge>
              <Badge variant="info">
                {totalCount.toLocaleString("id-ID")}{" "}
                {viewMode === "shipment"
                  ? "shipment"
                  : viewMode === "ac"
                    ? "AC"
                    : "toko"}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTempadResponsesModal(true)}
                title="Lihat cepat pesanan yang sudah diisi Anak Toko atau AC/AM beserta status pesanan dan alasannya"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] transition hover:bg-amber-300 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Respon Toko &amp; AC/AM</span>
                <span className="rounded-full bg-zinc-900 px-1.5 py-0.5 text-[10px] font-black text-[#FFD100]">
                  {tempadResponseCount.toLocaleString("id-ID")}
                </span>
              </button>
              <button
                type="button"
                onClick={handleOpenLiveSheets}
                disabled={openingSheets}
                title="Buka Google Sheets Live (6 tab, rolling 2 hari: Hari Ini & Kemarin)"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-emerald-600 px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {openingSheets ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Sheets Live</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFullMode(true)}
                title="Mode Full: tampilkan Navbar + Sheet saja memenuhi layar"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#00529B] px-3 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition hover:bg-blue-800"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Mode Full</span>
              </button>
              <InfoPopup
                content={HELP_CONTENT.dashboard}
                buttonLabel="Panduan Monitoring"
              />
            </div>
          </div>

          {/* Kartu Rekap PIC */}
          <PicRecapBar
            recap={recap}
            selectedPic={filters.pic}
            loading={loading && recap.length === 0}
            onSelectPic={(nextPic) =>
              handleFiltersChange({
                pic: filters.pic === nextPic ? "ALL" : nextPic,
              })
            }
          />

          {/* Bar Filter 2-Lapis Gaya Looker/Alfamart + Tanggal Fleksibel */}
          <FilterBar
            filters={filters}
            facets={facets}
            availableDates={availableDates}
            statusOptions={initialData.dropdowns.status ?? []}
            picOptions={initialData.activePics}
            extraHours={facets.jams}
            userName={userName}
            lastUpdatedLabel={lastUpdatedLabel}
            sseConnected={sseConnected}
            hideSampaiTujuan={hideSampaiTujuan}
            wrapText={layoutPrefs.wrapText}
            visibleColCount={visibleColCount}
            refreshing={refreshing || loading}
            showSpreadsheetControls={viewMode === "shipment"}
            onChange={handleFiltersChange}
            onToggleHideSampaiTujuan={() => {
              setPage(1);
              setHideSampaiTujuan((v) => !v);
            }}
            onToggleWrapText={() =>
              updateLayoutPrefs((prev) => ({
                ...prev,
                wrapText: !prev.wrapText,
              }))
            }
            onOpenColumnDrawer={() => setShowColumnDrawer(true)}
            onExportCsv={handleExportCsv}
            onManualRefresh={() => void fetchData({ silent: true, fresh: true })}
            onReset={handleResetFilters}
          />
        </>
      )}

      {error && (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      )}

      {/* Workbook Utama (Top Excel Sheet Tabs + Spreadsheet / Rekap AC / Rekap Toko + Pagination) */}
      <div
        ref={workbookRef}
        style={
          isFullMode
            ? {
                height: fullWorkbookHeight ?? "calc(100dvh - 92px)",
              }
            : undefined
        }
        className={`flex flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B] ${
          isFullMode ? "min-h-[380px]" : ""
        }`}
      >
        {/* Top Sheet Mode Switcher */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-zinc-100 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "shipment",
                  label: "Sheet1: Spreadsheet Shipment",
                  icon: Table2,
                },
                { id: "ac", label: "Sheet2: Rekap Per AC", icon: Users },
                { id: "store", label: "Sheet3: Rekap Per Toko", icon: Store },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setViewMode(tab.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-black transition ${
                    active
                      ? "border-zinc-900 bg-white text-[#00529B] shadow-[2px_2px_0px_#18181B]"
                      : "border-transparent text-zinc-600 hover:bg-zinc-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold text-zinc-600">
              Total:{" "}
              <span className="text-zinc-900">
                {totalCount.toLocaleString("id-ID")}
              </span>{" "}
              data
            </span>

            <button
              type="button"
              onClick={() => setShowTempadResponsesModal(true)}
              title="Cek cepat pesanan yang sudah diisi Anak Toko & AC/AM beserta status & alasannya"
              className={`inline-flex h-7 items-center gap-1 rounded-lg border-2 border-zinc-900 px-2.5 text-[11px] font-black transition cursor-pointer ${
                filters.source === "TEMPAD" ||
                filters.source === "TOKO" ||
                filters.source === "AC_AM"
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-[#FFD100] text-zinc-950 hover:bg-amber-300"
              }`}
            >
              <Users className="h-3 w-3" aria-hidden="true" />
              <span>
                Respon TemPad ({tempadResponseCount.toLocaleString("id-ID")})
              </span>
            </button>

            {isFullMode && viewMode === "shipment" && (
              <button
                type="button"
                onClick={() => setShowColumnDrawer(true)}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-900 bg-emerald-600 px-2.5 text-[11px] font-black text-white hover:bg-emerald-700"
              >
                <Columns3 className="h-3 w-3" />
                <span>Atur Kolom ({visibleColCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsFullMode((v) => !v)}
              aria-pressed={isFullMode}
              title={
                isFullMode
                  ? "Kembali tampilkan filter & kartu PIC (atau tekan Esc)"
                  : "Mode Full: hanya tampil Navbar & Sheet penuh layar"
              }
              className={`inline-flex h-7 items-center gap-1 rounded-lg border-2 border-zinc-900 px-2.5 text-[11px] font-black transition ${
                isFullMode
                  ? "bg-[#FFD100] text-zinc-950 hover:bg-amber-300"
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

        {loading &&
        ((viewMode === "shipment" && tickets.length === 0) ||
          (viewMode === "ac" && acRows.length === 0) ||
          (viewMode === "store" && storeRows.length === 0)) ? (
          <div className="flex flex-col items-center justify-center gap-2 p-14 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#00529B]" />
            <p className="text-sm font-bold text-zinc-600">
              Memuat spreadsheet monitoring...
            </p>
          </div>
        ) : viewMode === "shipment" ? (
          tickets.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-base font-black text-zinc-900">
                Tidak ada data shipment yang cocok dengan filter ini
              </p>
              <p className="mt-1 text-xs font-semibold text-zinc-500">
                Coba ubah filter, centang &ldquo;Tampilkan Kemarin&rdquo;, atau
                buka tanggal data terakhir.
              </p>
              {latestAvailableDate && (
                <button
                  type="button"
                  onClick={() =>
                    handleFiltersChange({
                      dateMode: "SINGLE",
                      tanggal: latestAvailableDate,
                      includeYesterday: false,
                    })
                  }
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-4 py-2 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B]"
                >
                  <Calendar className="h-4 w-4" />
                  <span>Buka Data Terakhir ({latestAvailableDate})</span>
                </button>
              )}
            </div>
          ) : (
            <MonitoringSpreadsheet
              tickets={tickets}
              dropdowns={initialData.dropdowns}
              layoutPrefs={layoutPrefs}
              referenceToday={todayWib}
              sortBy={sortBy}
              sortDir={sortDir}
              isFullMode={isFullMode}
              onSortChange={handleSortChange}
              onChangeLayoutPrefs={updateLayoutPrefs}
              onSaveInlineTicket={handleSaveInlineTicket}
              onOpenDrawer={(ticket) => {
                const idx = tickets.findIndex((t) => t.id === ticket.id);
                setDrawerQueue({ tickets, index: Math.max(0, idx) });
              }}
              onOpenWaChat={(ticket) => {
                setWaChatTarget({
                  mode: "ticket",
                  cabang: ticket.cabang || "-",
                  namaAc: ticket.nama_ac || "-",
                  noAc: ticket.no_ac,
                  namaAm: ticket.nama_am,
                  noAm: ticket.no_am,
                  kodeToko: ticket.kode_toko,
                  namaToko: ticket.nama_toko,
                  ticket,
                });
              }}
            />
          )
        ) : viewMode === "ac" ? (
          <div
            className={`overflow-auto ${
              isFullMode ? "min-h-0 flex-1" : "max-h-[calc(100dvh-160px)]"
            }`}
          >
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="border-b-2 border-zinc-900 bg-zinc-900 text-[11px] font-black uppercase text-white">
                  <th className="px-4 py-3">Nama AC</th>
                  <th className="px-4 py-3">Branch / PIC</th>
                  <th className="px-4 py-3 text-center">Toko</th>
                  <th className="px-4 py-3">Pending / Selesai</th>
                  <th className="px-4 py-3">DS / REG</th>
                  <th className="px-4 py-3">SLA Terberat</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {acRows.map((row) => {
                  const acKey = `${row.cabang.trim().toUpperCase()}|${row.nama_ac.trim().replace(/\s+/g, " ").toUpperCase()}`;
                  const contactedInfo = getAcContactedInfo(row.cabang, row.nama_ac);
                  return (
                    <tr
                      key={`${row.cabang}-${row.nama_ac}`}
                      onClick={() =>
                        setSelectedGroup({
                          mode: "ac",
                          cabang: row.cabang,
                          pic: row.pic,
                          nama_ac: row.nama_ac,
                          no_ac: row.no_ac,
                          total_toko: row.total_toko,
                          title: row.nama_ac,
                          total_shipment: row.total_shipment,
                          pending_shipment: row.pending_shipment,
                        })
                      }
                      className={`cursor-pointer transition-colors ${
                        contactedInfo
                          ? "bg-emerald-50/75 hover:bg-emerald-100/70"
                          : "hover:bg-[#FFFDF5]"
                      }`}
                    >
                      <td
                        className={`px-4 py-3 font-black text-zinc-900 ${
                          contactedInfo
                            ? "border-l-4 border-l-emerald-600"
                            : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{row.nama_ac}</span>
                          {contactedInfo ? (
                            <span
                              title={
                                contactedInfo.by
                                  ? `Sudah dikirim WA ${contactedInfo.count}x (terakhir jam ${contactedInfo.at} oleh ${contactedInfo.by})`
                                  : `Sudah dikirim WA ${contactedInfo.count}x (terakhir jam ${contactedInfo.at})`
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-emerald-600 bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900"
                            >
                              <Check className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>
                                Sudah WA ({contactedInfo.count}x
                                {contactedInfo.at ? ` • ${contactedInfo.at}` : ""})
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Belum WA
                            </span>
                          )}
                        </div>
                        <div
                          className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-zinc-600"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {editingAcKey === acKey ? (
                            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-zinc-900 bg-amber-50 p-1">
                              <input
                                type="tel"
                                value={acPhoneDraft}
                                onChange={(e) => setAcPhoneDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleSaveInlineAcPhone(row);
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    setEditingAcKey(null);
                                  }
                                }}
                                placeholder="No. WA AC..."
                                aria-label={`Edit Nomor AC ${row.nama_ac}`}
                                className="h-6 w-32 rounded border border-zinc-400 bg-white px-1.5 font-mono text-[11px] font-bold text-zinc-900 focus:border-[#00529B] focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={savingAcPhone}
                                onClick={() => void handleSaveInlineAcPhone(row)}
                                aria-label="Simpan nomor AC"
                                className="inline-flex h-6 items-center gap-1 rounded bg-[#00529B] px-1.5 text-[10px] font-black text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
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
                                onClick={() => setEditingAcKey(null)}
                                aria-label="Batal edit nomor AC"
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <Phone className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                              <span className="font-mono text-[11px] font-bold text-zinc-700">
                                {row.no_ac || "Belum ada No. AC"}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAcKey(acKey);
                                  setAcPhoneDraft(row.no_ac ?? "");
                                }}
                                title="Edit nomor WhatsApp AC untuk dipakai bersama semua PIC"
                                className="inline-flex items-center gap-0.5 rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#00529B] hover:border-[#00529B] hover:bg-blue-50 cursor-pointer"
                              >
                                <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>{row.no_ac ? "Ubah" : "Isi No"}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-zinc-800">{row.cabang}</p>
                        <p className="text-[11px] font-semibold text-zinc-500">
                          PIC: {row.pic}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-black text-[#00529B]">
                        {row.total_toko}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-black text-[#E31E24]">
                          {row.pending_shipment} Pending
                        </span>{" "}
                        <span className="text-zinc-400">/</span>{" "}
                        <span className="font-bold text-emerald-700">
                          {row.selesai_shipment} Selesai
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold">
                        DS {row.ds_shipment} • REG {row.reg_shipment}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={getSlaBadgeVariant(row.max_sla)}>
                          {row.max_sla || "-"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setWaChatTarget({
                                mode: "ac",
                                cabang: row.cabang,
                                namaAc: row.nama_ac,
                                noAc: row.no_ac,
                                totalToko: row.total_toko,
                                totalShipment: row.total_shipment,
                                totalPending: row.pending_shipment,
                                totalSelesai: row.selesai_shipment,
                                jumlahDs: row.ds_shipment,
                                jumlahReg: row.reg_shipment,
                                slaTerberat: row.max_sla,
                              });
                            }}
                            title={
                              contactedInfo
                                ? `Sudah di-WA ${contactedInfo.count}x (terakhir ${contactedInfo.at}${contactedInfo.by ? ` oleh ${contactedInfo.by}` : ""}). Klik jika ingin kirim WA lagi.`
                                : `Kirim pesan WhatsApp ke AC ${row.nama_ac}`
                            }
                            className={`inline-flex h-8 items-center gap-1 rounded-lg border-2 px-2.5 text-xs font-black transition cursor-pointer ${
                              contactedInfo
                                ? "border-emerald-700 bg-emerald-100 text-emerald-950 hover:bg-emerald-200"
                                : "border-zinc-900 bg-emerald-600 text-white hover:bg-emerald-700"
                            }`}
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>{contactedInfo ? "WA Lagi" : "WA"}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div
            className={`overflow-auto ${
              isFullMode ? "min-h-0 flex-1" : "max-h-[calc(100dvh-160px)]"
            }`}
          >
            <table className="w-full min-w-[840px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="border-b-2 border-zinc-900 bg-zinc-900 text-[11px] font-black uppercase text-white">
                  <th className="px-4 py-3">Toko</th>
                  <th className="px-4 py-3">Branch / AC</th>
                  <th className="px-4 py-3">Pending / Selesai</th>
                  <th className="px-4 py-3">DS / REG</th>
                  <th className="px-4 py-3">SLA Terberat</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {storeRows.map((row) => (
                  <tr
                    key={`${row.cabang}-${row.kode_toko}`}
                    onClick={() =>
                      setSelectedGroup({
                        mode: "store",
                        cabang: row.cabang,
                        pic: row.pic,
                        kode_toko: row.kode_toko,
                        nama_ac: row.nama_ac,
                        no_ac: row.no_ac,
                        nama_am: row.nama_am,
                        no_am: row.no_am,
                        title: `[${row.kode_toko}] ${row.nama_toko}`,
                        total_shipment: row.total_shipment,
                        pending_shipment: row.pending_shipment,
                      })
                    }
                    className="cursor-pointer hover:bg-[#FFFDF5]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-mono font-black text-[#00529B]">
                        {row.kode_toko}
                      </p>
                      <p className="font-bold text-zinc-900">{row.nama_toko}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-zinc-800">{row.cabang}</p>
                      <p className="text-[11px] font-semibold text-zinc-500">
                        AC: {row.nama_ac} • PIC: {row.pic}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-black text-[#E31E24]">
                        {row.pending_shipment} Pending
                      </span>{" "}
                      <span className="text-zinc-400">/</span>{" "}
                      <span className="font-bold text-emerald-700">
                        {row.selesai_shipment} Selesai
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold">
                      DS {row.ds_shipment} • REG {row.reg_shipment}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={getSlaBadgeVariant(row.max_sla)}>
                        {row.max_sla || "-"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setWaChatTarget({
                            mode: "store",
                            cabang: row.cabang,
                            namaAc: row.nama_ac,
                            noAc: row.no_ac,
                            namaAm: row.nama_am,
                            noAm: row.no_am,
                            kodeToko: row.kode_toko,
                            namaToko: row.nama_toko,
                            totalShipment: row.total_shipment,
                            totalPending: row.pending_shipment,
                            totalSelesai: row.selesai_shipment,
                            jumlahDs: row.ds_shipment,
                            jumlahReg: row.reg_shipment,
                            slaTerberat: row.max_sla,
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-emerald-600 px-2.5 text-xs font-black text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WA</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Pagination */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-zinc-900 bg-zinc-100 px-3 py-2">
          <div className="text-xs font-bold text-zinc-600">
            {viewMode === "shipment"
              ? "Urutan default A–Z: PIC → Nama AC → Kode Toko → Shipment"
              : viewMode === "ac"
                ? `Rekapitulasi per AC • ${acRows.filter((r) => Boolean(getAcContactedInfo(r.cabang, r.nama_ac))).length} / ${acRows.length} Sudah WA`
                : "Rekapitulasi per Toko"}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-zinc-700">
            <select
              value={pageSize}
              onChange={(e) => {
                setPage(1);
                setPageSize(Number(e.target.value) as 25 | 50 | 100);
              }}
              aria-label="Jumlah baris per halaman"
              className="h-8 rounded-lg border border-zinc-300 bg-white px-2 text-xs font-extrabold text-zinc-900"
            >
              <option value={25}>25 baris</option>
              <option value={50}>50 baris</option>
              <option value={100}>100 baris</option>
            </select>

            <span>
              Hal {page} / {totalPages} ({totalCount.toLocaleString("id-ID")})
            </span>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Halaman sebelumnya"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900 disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Halaman berikutnya"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900 disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Drawer Atur Kolom & Sel (Tersimpan ke Akun PIC) */}
      <ColumnLayoutDrawer
        open={showColumnDrawer}
        userName={userName}
        prefs={layoutPrefs}
        syncStatus={layoutSyncStatus}
        onChangePrefs={updateLayoutPrefs}
        onClose={() => setShowColumnDrawer(false)}
      />

      {/* Popup Detail AC / Toko */}
      <GroupDetailModal
        target={selectedGroup}
        filters={filters}
        hideSampaiTujuan={hideSampaiTujuan}
        refreshTrigger={groupRefreshTrigger}
        onClose={() => setSelectedGroup(null)}
        onSelectTicketForEdit={(ticket, siblings) => {
          const idx = siblings.findIndex((s) => s.id === ticket.id);
          setDrawerQueue({ tickets: siblings, index: Math.max(0, idx) });
        }}
        onOpenWaChat={(waTarget) => setWaChatTarget(waTarget)}
        onContactUpdated={(payload) => {
          applyContactPhoneLocally(payload);
          showToast(
            `No. ${payload.scope.toUpperCase()} disimpan (${payload.phone}) untuk semua PIC!`
          );
        }}
      />

      {/* Drawer Edit Detail Lengkap */}
      <TicketEditDrawer
        ticket={activeDrawerTicket}
        dropdowns={initialData.dropdowns}
        hasNextTicket={
          Boolean(drawerQueue) &&
          (drawerQueue?.index ?? 0) < (drawerQueue?.tickets.length ?? 0) - 1
        }
        onClose={() => setDrawerQueue(null)}
        onSaved={(updated, goNext) => {
          setTickets((prev) =>
            prev.map((row) =>
              row.id === updated.id ||
              (row.tanggal === updated.tanggal &&
                row.tipe === updated.tipe &&
                row.shipment === updated.shipment)
                ? { ...row, ...updated }
                : row
            )
          );
          setGroupRefreshTrigger((n) => n + 1);
          if (goNext && drawerQueue) {
            setDrawerQueue((q) =>
              q && q.index + 1 < q.tickets.length
                ? { ...q, index: q.index + 1 }
                : null
            );
          } else {
            setDrawerQueue(null);
          }
          showToast(`${updated.shipment} diperbarui!`);
        }}
        onOpenWaChat={(waTarget) => setWaChatTarget(waTarget)}
      />

      {/* Modal Chat WhatsApp */}
      <WaChatModal
        target={waChatTarget}
        filters={filters}
        hideSampaiTujuan={hideSampaiTujuan}
        userId={userId}
        userName={userName}
        picDisplayName={picDisplayName}
        picOfficePhone={picOfficePhone}
        picSignature={picSignature}
        contactedInfo={
          waChatTarget
            ? getAcContactedInfo(waChatTarget.cabang, waChatTarget.namaAc)
            : null
        }
        onContacted={(t) => {
          markAcContacted(t.cabang, t.namaAc, false);
          void fetchWaContactSummary(filters.tanggal);
        }}
        onContactUpdated={(payload) => {
          applyContactPhoneLocally(payload);
          showToast(
            `No. ${payload.scope.toUpperCase()} disimpan (${payload.phone}) untuk semua PIC!`
          );
        }}
        onClose={() => setWaChatTarget(null)}
      />

      {/* Modal Cek Cepat Pesanan Diisi Anak Toko / AC / AM */}
      <TempadResponsesModal
        open={showTempadResponsesModal}
        filters={filters}
        userName={userName}
        onClose={() => setShowTempadResponsesModal(false)}
        onOpenTicketDrawer={(ticket, allTickets) => {
          setShowTempadResponsesModal(false);
          const idx = allTickets.findIndex((s) => s.id === ticket.id);
          setDrawerQueue({ tickets: allTickets, index: Math.max(0, idx) });
        }}
        onApplySourceToSheet={(src) => {
          handleFiltersChange({ source: src });
          setViewMode("shipment");
        }}
      />
    </div>
  );
}
