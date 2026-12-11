"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  List,
  Loader2,
  MessageCircle,
  Store,
  Upload,
  UserCheck,
} from "lucide-react";
import type {
  AcRecapRow,
  InitialDashboardData,
  MonitoringTicket,
  PicRecapItem,
  StoreRecapRow,
} from "@/types/database";
import {
  FilterBar,
  type DashboardFilters,
} from "@/components/dashboard/filter-bar";
import {
  GroupDetailModal,
  type SelectedGroupTarget,
} from "@/components/dashboard/group-detail-modal";
import { PicRecapBar } from "@/components/dashboard/pic-recap-bar";
import { TicketEditDrawer } from "@/components/dashboard/ticket-edit-drawer";
import {
  WaChatModal,
  type WaChatTarget,
} from "@/components/dashboard/wa-chat-modal";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InfoPopup } from "@/components/ui/info-popup";
import {
  clearDeviceCacheByPrefix,
  readDeviceCache,
  writeDeviceCache,
} from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";
import { HELP_CONTENT } from "@/lib/help-content";
import {
  parseKendalaTag,
  parseTicketUpdateSource,
} from "@/lib/ticket-source";
import {
  formatJamColon,
  formatJamRange,
  formatTanggalIndo,
  shiftDateWIB,
} from "@/lib/utils";

type MonitoringViewMode = "ac" | "store" | "shipment";

interface MonitoringDashboardProps {
  initialData: InitialDashboardData;
  initialPicFilter?: string;
  initialSlaFilter?: string;
  initialSearchQuery?: string;
  initialViewMode?: MonitoringViewMode;
  initialPageSize?: number;
  picDisplayName?: string;
  picOfficePhone?: string | null;
  picSignature?: string | null;
  forbiddenNotice?: boolean;
  userName: string;
}

function getStatusBadgeVariant(
  status: string
): "danger" | "warning" | "info" | "success" | "neutral" {
  const s = status.trim().toLowerCase();
  if (
    s === "selesai" ||
    s === "done" ||
    s === "closed" ||
    s === "sudah batal" ||
    s === "sudah dikirim"
  ) {
    return "success";
  }
  if (s === "belum") return "danger";
  if (s.includes("eskalasi")) return "warning";
  if (s.includes("proses") || s.includes("menunggu")) return "info";
  return "neutral";
}

function isTicketFinishedStatus(status: string | null | undefined): boolean {
  const s = (status ?? "").trim().toLowerCase();
  return (
    s === "selesai" ||
    s === "done" ||
    s === "closed" ||
    s === "sudah batal" ||
    s === "sudah dikirim"
  );
}

function getSlaBadgeVariant(
  sla: string | null
): "danger" | "warning" | "neutral" {
  if (!sla) return "neutral";
  if (sla.startsWith("7.") || sla.startsWith("6.")) return "danger";
  if (sla.startsWith("4.") || sla.startsWith("5.")) return "warning";
  return "neutral";
}

export function MonitoringDashboard({
  initialData,
  initialPicFilter = "ALL",
  initialSlaFilter = "ALL",
  initialSearchQuery = "",
  initialViewMode = "ac",
  initialPageSize,
  picDisplayName,
  picOfficePhone = null,
  picSignature = null,
  forbiddenNotice = false,
  userName,
}: MonitoringDashboardProps) {
  const [viewMode, setViewMode] = useState<MonitoringViewMode>(initialViewMode);

  const [filters, setFilters] = useState<DashboardFilters>({
    tanggal: initialData.tanggal,
    tipe: "ALL",
    jam: "ALL",
    sla: initialSlaFilter || "ALL",
    status: "ALL",
    pic: initialPicFilter || "ALL",
    source: "ALL",
    q: initialSearchQuery,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(
    initialPageSize === 50 ? 50 : initialData.pageSize
  );

  const [acRows, setAcRows] = useState<AcRecapRow[]>([]);
  const [storeRows, setStoreRows] = useState<StoreRecapRow[]>([]);
  const [tickets, setTickets] = useState<MonitoringTicket[]>(initialData.tickets);

  const [totalCount, setTotalCount] = useState(initialData.totalCount);
  const [totalPages, setTotalPages] = useState(initialData.totalPages);
  const [recap, setRecap] = useState<PicRecapItem[]>(initialData.recap);
  const [latestAvailableDate, setLatestAvailableDate] = useState<string | null>(
    null
  );
  const [latestPullJam, setLatestPullJam] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [rpcMissing, setRpcMissing] = useState(false);
  const [hideSampaiTujuan, setHideSampaiTujuan] = useState(false);
  const [openCompletedMap, setOpenCompletedMap] = useState<
    Record<string, boolean>
  >({});

  const [selectedGroup, setSelectedGroup] =
    useState<SelectedGroupTarget | null>(null);
  const [selectedGroupTanggal, setSelectedGroupTanggal] = useState<string | null>(
    null
  );
  const [groupRefreshTrigger, setGroupRefreshTrigger] = useState(0);

  const [drawerQueue, setDrawerQueue] = useState<{
    tickets: MonitoringTicket[];
    index: number;
  } | null>(null);
  const [waChatTarget, setWaChatTarget] = useState<WaChatTarget | null>(null);
  const [waChatTanggal, setWaChatTanggal] = useState<string | null>(null);

  // State Data Kemarin (mode minimalis terpisah, bisa dibuka kapan saja bila ada)
  const yesterdayDate = useMemo(
    () => shiftDateWIB(filters.tanggal, -1),
    [filters.tanggal]
  );
  const [openMainDay, setOpenMainDay] = useState(true);
  const [openYesterday, setOpenYesterday] = useState(false);
  const [yesterdayPage, setYesterdayPage] = useState(1);
  const [yesterdayAcRows, setYesterdayAcRows] = useState<AcRecapRow[]>([]);
  const [yesterdayStoreRows, setYesterdayStoreRows] = useState<StoreRecapRow[]>(
    []
  );
  const [yesterdayTickets, setYesterdayTickets] = useState<MonitoringTicket[]>(
    []
  );
  const [yesterdayTotalCount, setYesterdayTotalCount] = useState(0);
  const [yesterdayTotalPages, setYesterdayTotalPages] = useState(1);
  const [yesterdayRecap, setYesterdayRecap] = useState<PicRecapItem[]>([]);
  const [yesterdayLatestPullJam, setYesterdayLatestPullJam] = useState<
    string | null
  >(null);
  const [yesterdayLoading, setYesterdayLoading] = useState(false);
  const [yesterdayLoaded, setYesterdayLoaded] = useState(false);

  const hasMounted = useRef(false);

  const fetchData = useCallback(
    async (
      activeMode: MonitoringViewMode,
      activeFilters: DashboardFilters,
      targetPage: number,
      targetPageSize: number,
      shouldHideArrived: boolean
    ) => {
      const cacheKey = `mon:${activeMode}:${activeFilters.tanggal}:${activeFilters.tipe}:${activeFilters.jam}:${activeFilters.sla}:${activeFilters.status}:${activeFilters.pic}:${activeFilters.source}:${activeFilters.q}:${targetPage}:${targetPageSize}:${shouldHideArrived ? 1 : 0}`;
      const cached = readDeviceCache<{
        acRows?: AcRecapRow[];
        storeRows?: StoreRecapRow[];
        tickets?: MonitoringTicket[];
        totalCount: number;
        totalPages: number;
        recap: PicRecapItem[];
        latestAvailableDate: string | null;
        latestPullJam: string | null;
      }>(cacheKey, 300_000);

      if (cached) {
        if (activeMode === "ac" && cached.acRows) setAcRows(cached.acRows);
        else if (activeMode === "store" && cached.storeRows) {
          setStoreRows(cached.storeRows);
        } else if (activeMode === "shipment" && cached.tickets) {
          setTickets(cached.tickets);
        }
        setTotalCount(cached.totalCount);
        setTotalPages(cached.totalPages);
        setRecap(cached.recap);
        setLatestAvailableDate(cached.latestAvailableDate);
        setLatestPullJam(cached.latestPullJam);
        setLoading(false);
      } else {
        setLoading(true);
      }

      setError(null);
      setRpcMissing(false);

      try {
        const params = new URLSearchParams({
          tanggal: activeFilters.tanggal,
          tipe: activeFilters.tipe,
          jam: activeFilters.jam,
          sla: activeFilters.sla,
          status: activeFilters.status,
          pic: activeFilters.pic,
          source: activeFilters.source,
          q: activeFilters.q,
          page: String(targetPage),
          pageSize: String(targetPageSize),
          hideSampaiTujuan: shouldHideArrived ? "1" : "0",
        });

        if (activeMode === "shipment") {
          const res = await fetch(`/api/tickets?${params.toString()}`);
          const data = await res.json();

          if (!res.ok || !data.ok) {
            if (!cached) {
              setError(
                data.error ?? {
                  title: "Gagal Memuat Pesanan",
                  reason: "Server gagal mengambil data.",
                  action: "Muat ulang halaman.",
                }
              );
            }
            return;
          }

          const payload = {
            tickets: (data.tickets ?? []) as MonitoringTicket[],
            totalCount: Number(data.totalCount ?? 0),
            totalPages: Number(data.totalPages ?? 1),
            recap: (data.recap ?? []) as PicRecapItem[],
            latestAvailableDate: (data.latestAvailableDate ?? null) as string | null,
            latestPullJam: (data.latestPullJam ?? null) as string | null,
          };
          setTickets(payload.tickets);
          setTotalCount(payload.totalCount);
          setTotalPages(payload.totalPages);
          setRecap(payload.recap);
          setLatestAvailableDate(payload.latestAvailableDate);
          setLatestPullJam(payload.latestPullJam);
          writeDeviceCache(cacheKey, payload);
          return;
        }

        params.set("mode", activeMode);
        const res = await fetch(`/api/monitoring/grouped?${params.toString()}`);
        const data = await res.json();

        if (!res.ok || !data.ok) {
          if (data.rpcMissing) {
            setRpcMissing(true);
          }
          if (!cached) {
            setError(
              data.error ?? {
                title: "Gagal Memuat Rekap",
                reason: "Server gagal mengelompokkan data AC / Toko.",
                action: "Muat ulang halaman atau buka mode Per Shipment.",
              }
            );
            if (activeMode === "ac") setAcRows([]);
            else setStoreRows([]);
            setTotalCount(0);
            setTotalPages(1);
          }
          return;
        }

        const totalC = Number(data.totalCount ?? 0);
        const totalP = Number(data.totalPages ?? 1);
        const nextRecap = (data.recap ?? []) as PicRecapItem[];
        const nextLatestAvail = (data.latestAvailableDate ?? null) as string | null;
        const nextLatestPull = (data.latestPullJam ?? null) as string | null;

        if (activeMode === "ac") {
          const rows = (data.rows ?? []) as AcRecapRow[];
          setAcRows(rows);
          writeDeviceCache(cacheKey, {
            acRows: rows,
            totalCount: totalC,
            totalPages: totalP,
            recap: nextRecap,
            latestAvailableDate: nextLatestAvail,
            latestPullJam: nextLatestPull,
          });
        } else {
          const rows = (data.rows ?? []) as StoreRecapRow[];
          setStoreRows(rows);
          writeDeviceCache(cacheKey, {
            storeRows: rows,
            totalCount: totalC,
            totalPages: totalP,
            recap: nextRecap,
            latestAvailableDate: nextLatestAvail,
            latestPullJam: nextLatestPull,
          });
        }
        setTotalCount(totalC);
        setTotalPages(totalP);
        setRecap(nextRecap);
        setLatestAvailableDate(nextLatestAvail);
        setLatestPullJam(nextLatestPull);
      } catch {
        if (!cached) {
          setError({
            title: "Koneksi Terputus",
            reason: "Tidak dapat terhubung ke server.",
            action: "Cek internet lalu muat ulang.",
          });
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const fetchYesterdayData = useCallback(
    async (
      activeMode: MonitoringViewMode,
      activeFilters: DashboardFilters,
      targetDate: string,
      targetPage: number,
      targetPageSize: number,
      shouldHideArrived: boolean
    ) => {
      const cacheKey = `yest:${activeMode}:${targetDate}:${activeFilters.tipe}:${activeFilters.jam}:${activeFilters.sla}:${activeFilters.status}:${activeFilters.pic}:${activeFilters.source}:${activeFilters.q}:${targetPage}:${targetPageSize}:${shouldHideArrived ? 1 : 0}`;
      const cached = readDeviceCache<{
        acRows?: AcRecapRow[];
        storeRows?: StoreRecapRow[];
        tickets?: MonitoringTicket[];
        totalCount: number;
        totalPages: number;
        recap: PicRecapItem[];
        latestPullJam: string | null;
      }>(cacheKey, 300_000);

      if (cached) {
        if (activeMode === "ac" && cached.acRows) {
          setYesterdayAcRows(cached.acRows);
        } else if (activeMode === "store" && cached.storeRows) {
          setYesterdayStoreRows(cached.storeRows);
        } else if (activeMode === "shipment" && cached.tickets) {
          setYesterdayTickets(cached.tickets);
        }
        setYesterdayTotalCount(cached.totalCount);
        setYesterdayTotalPages(cached.totalPages);
        setYesterdayRecap(cached.recap);
        setYesterdayLatestPullJam(cached.latestPullJam);
        setYesterdayLoading(false);
      } else {
        setYesterdayLoading(true);
      }

      try {
        const params = new URLSearchParams({
          tanggal: targetDate,
          tipe: activeFilters.tipe,
          jam: activeFilters.jam,
          sla: activeFilters.sla,
          status: activeFilters.status,
          pic: activeFilters.pic,
          source: activeFilters.source,
          q: activeFilters.q,
          page: String(targetPage),
          pageSize: String(targetPageSize),
          hideSampaiTujuan: shouldHideArrived ? "1" : "0",
        });

        if (activeMode === "shipment") {
          const res = await fetch(`/api/tickets?${params.toString()}`);
          const data = await res.json();
          if (!res.ok || !data.ok) {
            if (!cached) {
              setYesterdayTickets([]);
              setYesterdayTotalCount(0);
              setYesterdayTotalPages(1);
              setYesterdayRecap([]);
            }
            return;
          }
          const payload = {
            tickets: (data.tickets ?? []) as MonitoringTicket[],
            totalCount: Number(data.totalCount ?? 0),
            totalPages: Number(data.totalPages ?? 1),
            recap: (data.recap ?? []) as PicRecapItem[],
            latestPullJam: (data.latestPullJam ?? null) as string | null,
          };
          setYesterdayTickets(payload.tickets);
          setYesterdayTotalCount(payload.totalCount);
          setYesterdayTotalPages(payload.totalPages);
          setYesterdayRecap(payload.recap);
          setYesterdayLatestPullJam(payload.latestPullJam);
          writeDeviceCache(cacheKey, payload);
          return;
        }

        params.set("mode", activeMode);
        const res = await fetch(`/api/monitoring/grouped?${params.toString()}`);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          if (!cached) {
            if (activeMode === "ac") setYesterdayAcRows([]);
            else setYesterdayStoreRows([]);
            setYesterdayTotalCount(0);
            setYesterdayTotalPages(1);
            setYesterdayRecap([]);
          }
          return;
        }

        const totalC = Number(data.totalCount ?? 0);
        const totalP = Number(data.totalPages ?? 1);
        const nextRecap = (data.recap ?? []) as PicRecapItem[];
        const nextLatestPull = (data.latestPullJam ?? null) as string | null;

        if (activeMode === "ac") {
          const rows = (data.rows ?? []) as AcRecapRow[];
          setYesterdayAcRows(rows);
          writeDeviceCache(cacheKey, {
            acRows: rows,
            totalCount: totalC,
            totalPages: totalP,
            recap: nextRecap,
            latestPullJam: nextLatestPull,
          });
        } else {
          const rows = (data.rows ?? []) as StoreRecapRow[];
          setYesterdayStoreRows(rows);
          writeDeviceCache(cacheKey, {
            storeRows: rows,
            totalCount: totalC,
            totalPages: totalP,
            recap: nextRecap,
            latestPullJam: nextLatestPull,
          });
        }
        setYesterdayTotalCount(totalC);
        setYesterdayTotalPages(totalP);
        setYesterdayRecap(nextRecap);
        setYesterdayLatestPullJam(nextLatestPull);
      } catch {
        // Abaikan error minor saat cek data kemarin
      } finally {
        setYesterdayLoading(false);
        setYesterdayLoaded(true);
      }
    },
    []
  );

  // Fetch utama (hari terpilih) — tidak lagi memicu query kemarin saat awal buka!
  useEffect(() => {
    const delay = hasMounted.current && filters.q ? 350 : 0;
    hasMounted.current = true;
    const timer = setTimeout(() => {
      void fetchData(viewMode, filters, page, pageSize, hideSampaiTujuan);
    }, delay);

    return () => clearTimeout(timer);
  }, [
    viewMode,
    filters,
    page,
    pageSize,
    hideSampaiTujuan,
    fetchData,
  ]);

  // Lazy-load Data Kemarin: hanya query saat panel "Data Kemarin" benar-benar dibuka
  useEffect(() => {
    if (!openYesterday) return;
    const delay = filters.q ? 350 : 0;
    const timer = setTimeout(() => {
      void fetchYesterdayData(
        viewMode,
        filters,
        yesterdayDate,
        yesterdayPage,
        pageSize,
        hideSampaiTujuan
      );
    }, delay);

    return () => clearTimeout(timer);
  }, [
    openYesterday,
    viewMode,
    filters,
    yesterdayPage,
    yesterdayDate,
    pageSize,
    hideSampaiTujuan,
    fetchYesterdayData,
  ]);

  function handleViewModeChange(nextMode: MonitoringViewMode) {
    if (nextMode === viewMode) return;
    setPage(1);
    setYesterdayPage(1);
    setSelectedGroup(null);
    setSelectedGroupTanggal(null);
    setDrawerQueue(null);
    setViewMode(nextMode);
  }

  function handleFiltersChange(next: Partial<DashboardFilters>) {
    setPage(1);
    setYesterdayPage(1);
    setSelectedGroup(null);
    setSelectedGroupTanggal(null);
    setDrawerQueue(null);
    if (next.source && next.source !== "ALL" && viewMode !== "shipment") {
      setViewMode("shipment");
    }
    setFilters((prev) => ({ ...prev, ...next }));
  }

  function handleResetFilters() {
    setPage(1);
    setYesterdayPage(1);
    setSelectedGroup(null);
    setSelectedGroupTanggal(null);
    setDrawerQueue(null);
    setFilters({
      tanggal: initialData.tanggal,
      tipe: "ALL",
      jam: "ALL",
      sla: "ALL",
      status: "ALL",
      pic: "ALL",
      source: "ALL",
      q: "",
    });
  }

  function handleTicketSaved(updated: MonitoringTicket, goNext: boolean) {
    clearDeviceCacheByPrefix("mon:");
    clearDeviceCacheByPrefix("yest:");
    setTickets((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setYesterdayTickets((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );

    if (selectedGroup) {
      setGroupRefreshTrigger((n) => n + 1);
    }

    void fetchData(viewMode, filters, page, pageSize, hideSampaiTujuan);
    if (openYesterday) {
      void fetchYesterdayData(
        viewMode,
        filters,
        yesterdayDate,
        yesterdayPage,
        pageSize,
        hideSampaiTujuan
      );
    }

    setDrawerQueue((prev) => {
      if (!prev) return null;
      const updatedList = prev.tickets.map((t) =>
        t.id === updated.id ? updated : t
      );
      if (goNext) {
        const nextIdx = prev.index + 1;
        if (nextIdx < updatedList.length) {
          return { tickets: updatedList, index: nextIdx };
        }
        return null;
      }
      return { tickets: updatedList, index: prev.index };
    });
  }

  const extraHours = useMemo(
    () => tickets.map((t) => t.jam).filter(Boolean),
    [tickets]
  );

  const picOptions = useMemo(() => {
    const set = new Set<string>(initialData.activePics);
    for (const r of recap) set.add(r.pic);
    return Array.from(set);
  }, [initialData.activePics, recap]);

  const activeTicket =
    drawerQueue !== null ? drawerQueue.tickets[drawerQueue.index] ?? null : null;

  const totalPendingGlobal = useMemo(
    () => recap.reduce((sum, item) => sum + item.pending_tiket, 0),
    [recap]
  );

  const unitLabel =
    viewMode === "ac" ? "AC" : viewMode === "store" ? "toko" : "pesanan";

  return (
    <div className="space-y-5">
      {forbiddenNotice ? (
        <AlertBanner
          variant="warning"
          title="Menu Panel Admin Khusus Super Admin"
          description={`Anda login sebagai ${userName}.`}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
            Monitoring Pesanan
          </h1>
          <Badge variant="neutral">{formatTanggalIndo(filters.tanggal)}</Badge>
          {latestPullJam ? (
            <Badge variant="info">
              <Clock className="h-3 w-3" />
              Tarikan Terbaru: {formatJamColon(latestPullJam)}
            </Badge>
          ) : null}
          <Badge variant="info">
            {totalCount.toLocaleString("id-ID")} {unitLabel}
          </Badge>
          {totalPendingGlobal > 0 ? (
            <Badge variant="warning">
              {totalPendingGlobal.toLocaleString("id-ID")} pending
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <InfoPopup
            content={HELP_CONTENT.dashboard}
            buttonLabel="Cara Pakai"
          />
          <Link href="/upload/" prefetch={false}>
            <Button size="sm">
              <Upload className="h-4 w-4" />
              Upload Data Baru
            </Button>
          </Link>
        </div>
      </div>

      <PicRecapBar
        recap={recap}
        selectedPic={filters.pic}
        onSelectPic={(pic) => handleFiltersChange({ pic })}
        loading={loading}
      />

      {/* Pemilih Tampilan: Per AC / Per Toko / Per Shipment */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-zinc-900 bg-white px-4 py-3 shadow-[3px_3px_0px_#18181B]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-black uppercase tracking-wide text-zinc-500">
            Tampilan:
          </span>

          <button
            type="button"
            onClick={() => handleViewModeChange("ac")}
            className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3.5 py-2 text-xs font-extrabold transition-all cursor-pointer ${
              viewMode === "ac"
                ? "bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
                : "bg-[#FFFDF5] text-zinc-800 hover:bg-[#DBEAFE]"
            }`}
          >
            <UserCheck className="h-4 w-4" />
            Per AC
          </button>

          <button
            type="button"
            onClick={() => handleViewModeChange("store")}
            className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3.5 py-2 text-xs font-extrabold transition-all cursor-pointer ${
              viewMode === "store"
                ? "bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
                : "bg-[#FFFDF5] text-zinc-800 hover:bg-[#DBEAFE]"
            }`}
          >
            <Store className="h-4 w-4" />
            Per Toko
          </button>

          <button
            type="button"
            onClick={() => handleViewModeChange("shipment")}
            className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3.5 py-2 text-xs font-extrabold transition-all cursor-pointer ${
              viewMode === "shipment"
                ? "bg-zinc-900 text-[#FFD100] shadow-[2px_2px_0px_#E31E24]"
                : "bg-[#FFFDF5] text-zinc-800 hover:bg-zinc-100"
            }`}
          >
            <List className="h-4 w-4" />
            Per Shipment
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setSelectedGroup(null);
              setDrawerQueue(null);
              setHideSampaiTujuan((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 px-3 py-1.5 text-xs font-extrabold transition-all cursor-pointer ${
              hideSampaiTujuan
                ? "bg-amber-100 text-amber-950 shadow-[2px_2px_0px_#18181B]"
                : "bg-emerald-100 text-emerald-950 shadow-[2px_2px_0px_#18181B]"
            }`}
            title="Atur visibilitas status Sampai Tujuan"
          >
            {hideSampaiTujuan ? (
              <EyeOff className="h-3.5 w-3.5 text-amber-800" />
            ) : (
              <Eye className="h-3.5 w-3.5 text-emerald-800" />
            )}
            <span>
              {hideSampaiTujuan
                ? '"Sampai Tujuan" Disembunyikan'
                : 'Semua Data Ditampilkan'}
            </span>
          </button>
        </div>
      </div>

      <FilterBar
        filters={filters}
        statusOptions={
          initialData.dropdowns.status
            ? Array.from(
                new Set([
                  ...initialData.dropdowns.status,
                  "Sudah Batal",
                  "Sudah Dikirim",
                ])
              )
            : [
                "Belum",
                "Proses",
                "Menunggu Konfirmasi Toko",
                "Eskalasi Pusat Bantuan",
                "Sudah Batal",
                "Sudah Dikirim",
                "Selesai",
              ]
        }
        picOptions={picOptions}
        extraHours={extraHours}
        onChange={handleFiltersChange}
        onReset={handleResetFilters}
      />

      {error ? (
        <div className="space-y-2">
          <AlertBanner
            variant={rpcMissing ? "warning" : "error"}
            title={error.title}
            description={error.reason}
            actionHint={error.action}
          />
          {rpcMissing ? (
            <div>
              <Button
                size="sm"
                onClick={() => handleViewModeChange("shipment")}
              >
                Buka Tampilan Per Shipment Sekarang
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Tabel Monitoring (Dipisah Minimalis: Hari Ini & Kemarin) */}
      {(() => {
        const yesterdayPendingGlobal = yesterdayRecap.reduce(
          (sum, item) => sum + item.pending_tiket,
          0
        );

        const renderDaySection = (cfg: {
          title: string;
          tanggal: string;
          isOpen: boolean;
          onToggle: () => void;
          sectionLoading: boolean;
          sectionAcRows: AcRecapRow[];
          sectionStoreRows: StoreRecapRow[];
          sectionTickets: MonitoringTicket[];
          sectionTotalCount: number;
          sectionPage: number;
          sectionTotalPages: number;
          sectionLatestPullJam: string | null;
          sectionPendingGlobal: number;
          onPageChange: (nextPage: number) => void;
          isYesterday?: boolean;
          sectionNotLoadedYet?: boolean;
        }) => {
          const secStart =
            cfg.sectionTotalCount === 0
              ? 0
              : (cfg.sectionPage - 1) * pageSize + 1;
          const secEnd = Math.min(
            cfg.sectionPage * pageSize,
            cfg.sectionTotalCount
          );

          const doneToggleKey = `${cfg.tanggal}::${viewMode}`;
          const isDoneOpen = Boolean(openCompletedMap[doneToggleKey]);
          const toggleDoneRows = () =>
            setOpenCompletedMap((prev) => ({
              ...prev,
              [doneToggleKey]: !prev[doneToggleKey],
            }));

          const activeAcRows = cfg.sectionAcRows.filter(
            (r) => r.pending_shipment > 0
          );
          const doneAcRows = cfg.sectionAcRows.filter(
            (r) => r.pending_shipment === 0
          );

          const activeStoreRows = cfg.sectionStoreRows.filter(
            (r) => r.pending_shipment > 0
          );
          const doneStoreRows = cfg.sectionStoreRows.filter(
            (r) => r.pending_shipment === 0
          );

          const activeShipmentRows: Array<{
            row: MonitoringTicket;
            idx: number;
          }> = [];
          const doneShipmentRows: Array<{
            row: MonitoringTicket;
            idx: number;
          }> = [];
          cfg.sectionTickets.forEach((row, idx) => {
            if (isTicketFinishedStatus(row.status)) {
              doneShipmentRows.push({ row, idx });
            } else {
              activeShipmentRows.push({ row, idx });
            }
          });

          const renderAcRow = (row: AcRecapRow, isDoneRow = false) => (
            <tr
              key={`${cfg.tanggal}::${row.cabang}::${row.nama_ac}`}
              onClick={() => {
                setSelectedGroupTanggal(cfg.tanggal);
                setSelectedGroup({
                  mode: "ac",
                  title: row.nama_ac,
                  cabang: row.cabang,
                  pic: row.pic,
                  nama_ac: row.nama_ac,
                  no_ac: row.no_ac,
                  total_toko: row.total_toko,
                  total_shipment: row.total_shipment,
                  pending_shipment: row.pending_shipment,
                });
              }}
              className={`cursor-pointer transition-colors hover:bg-[#FFF8D6] ${
                isDoneRow ? "bg-emerald-50/30 opacity-85" : ""
              }`}
            >
              <td className="px-4 py-3.5">
                <div className="font-black text-zinc-900">{row.nama_ac}</div>
                {row.no_ac ? (
                  <div className="font-mono text-xs font-semibold text-zinc-500">
                    WA: {row.no_ac}
                  </div>
                ) : null}
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-zinc-800">
                  <Building2 className="h-3.5 w-3.5 text-[#00529B]" />
                  {row.cabang}
                </span>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                <span className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFFDF5] px-2.5 py-1 text-xs font-black text-zinc-900">
                  <Store className="h-3.5 w-3.5 text-[#E31E24]" />
                  {row.total_toko.toLocaleString("id-ID")} Toko
                </span>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                <div className="text-sm font-black text-zinc-900">
                  {row.total_shipment.toLocaleString("id-ID")} Shipment
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-bold text-zinc-500">
                  {row.ds_shipment > 0 ? <span>DS: {row.ds_shipment}</span> : null}
                  {row.ds_shipment > 0 && row.reg_shipment > 0 ? (
                    <span>&bull;</span>
                  ) : null}
                  {row.reg_shipment > 0 ? (
                    <span>REG: {row.reg_shipment}</span>
                  ) : null}
                  {row.first_jam || row.last_jam ? (
                    <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700">
                      <Clock className="h-2.5 w-2.5 text-[#00529B]" />
                      {formatJamRange(row.first_jam, row.last_jam)}
                    </span>
                  ) : null}
                </div>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={row.pending_shipment > 0 ? "danger" : "success"}>
                    {row.pending_shipment} Pending
                  </Badge>
                  {row.selesai_shipment > 0 ? (
                    <Badge variant="success">
                      {row.selesai_shipment} Selesai
                    </Badge>
                  ) : null}
                </div>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                <Badge variant={getSlaBadgeVariant(row.max_sla)}>
                  {row.max_sla ?? "-"}
                </Badge>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                {row.pic && row.pic !== "BELUM DIPETAKAN" ? (
                  <span className="text-xs font-extrabold text-zinc-900">
                    {row.pic}
                  </span>
                ) : (
                  <Badge variant="warning">Belum Dipetakan</Badge>
                )}
              </td>

              <td className="whitespace-nowrap px-4 py-3.5 text-right">
                <div className="inline-flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setWaChatTanggal(cfg.tanggal);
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
                        tarikanTerbaru: cfg.sectionLatestPullJam,
                      });
                    }}
                    title={`Chat WA ke AC ${row.nama_ac}`}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#25D366] px-2.5 py-1 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] hover:bg-[#1EBE5D] cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Chat AC
                  </button>
                  <span className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2.5 py-1 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B]">
                    <Eye className="h-3.5 w-3.5" />
                    Buka
                  </span>
                </div>
              </td>
            </tr>
          );

          const renderStoreRow = (row: StoreRecapRow, isDoneRow = false) => (
            <tr
              key={`${cfg.tanggal}::${row.cabang}::${row.kode_toko}`}
              onClick={() => {
                setSelectedGroupTanggal(cfg.tanggal);
                setSelectedGroup({
                  mode: "store",
                  title: `${row.kode_toko} - ${row.nama_toko}`,
                  cabang: row.cabang,
                  pic: row.pic,
                  kode_toko: row.kode_toko,
                  nama_ac: row.nama_ac,
                  no_ac: row.no_ac,
                  nama_am: row.nama_am,
                  no_am: row.no_am,
                  total_shipment: row.total_shipment,
                  pending_shipment: row.pending_shipment,
                });
              }}
              className={`cursor-pointer transition-colors hover:bg-[#FFF8D6] ${
                isDoneRow ? "bg-emerald-50/30 opacity-85" : ""
              }`}
            >
              <td className="px-4 py-3.5">
                <div className="font-black text-zinc-900">
                  <span className="font-mono text-[#00529B]">
                    {row.kode_toko}
                  </span>{" "}
                  &ndash; {row.nama_toko}
                </div>
                <div className="text-xs font-bold text-zinc-500">
                  {row.cabang}
                </div>
              </td>

              <td className="px-4 py-3.5">
                <div className="text-xs font-extrabold text-zinc-900">
                  AC: {row.nama_ac}
                </div>
                <div className="text-xs font-semibold text-zinc-500">
                  AM: {row.nama_am}
                </div>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                <div className="text-sm font-black text-zinc-900">
                  {row.total_shipment.toLocaleString("id-ID")} Shipment
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-bold text-zinc-500">
                  {row.ds_shipment > 0 ? <span>DS: {row.ds_shipment}</span> : null}
                  {row.ds_shipment > 0 && row.reg_shipment > 0 ? (
                    <span>&bull;</span>
                  ) : null}
                  {row.reg_shipment > 0 ? (
                    <span>REG: {row.reg_shipment}</span>
                  ) : null}
                  {row.first_jam || row.last_jam ? (
                    <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700">
                      <Clock className="h-2.5 w-2.5 text-[#00529B]" />
                      {formatJamRange(row.first_jam, row.last_jam)}
                    </span>
                  ) : null}
                </div>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={row.pending_shipment > 0 ? "danger" : "success"}>
                    {row.pending_shipment} Pending
                  </Badge>
                  {row.selesai_shipment > 0 ? (
                    <Badge variant="success">
                      {row.selesai_shipment} Selesai
                    </Badge>
                  ) : null}
                </div>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                <Badge variant={getSlaBadgeVariant(row.max_sla)}>
                  {row.max_sla ?? "-"}
                </Badge>
              </td>

              <td className="whitespace-nowrap px-4 py-3.5">
                {row.pic && row.pic !== "BELUM DIPETAKAN" ? (
                  <span className="text-xs font-extrabold text-zinc-900">
                    {row.pic}
                  </span>
                ) : (
                  <Badge variant="warning">Belum Dipetakan</Badge>
                )}
              </td>

              <td className="whitespace-nowrap px-4 py-3.5 text-right">
                <div className="inline-flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setWaChatTanggal(cfg.tanggal);
                      setWaChatTarget({
                        mode: "store",
                        cabang: row.cabang,
                        namaAc: row.nama_ac,
                        noAc: row.no_ac,
                        namaAm: row.nama_am,
                        noAm: row.no_am,
                        kodeToko: row.kode_toko,
                        namaToko: row.nama_toko,
                        totalToko: 1,
                        totalShipment: row.total_shipment,
                        totalPending: row.pending_shipment,
                        totalSelesai: row.selesai_shipment,
                        jumlahDs: row.ds_shipment,
                        jumlahReg: row.reg_shipment,
                        slaTerberat: row.max_sla,
                        tarikanTerbaru: cfg.sectionLatestPullJam,
                      });
                    }}
                    title={`Chat WA ke AC ${row.nama_ac} untuk toko ${row.kode_toko}`}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#25D366] px-2.5 py-1 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] hover:bg-[#1EBE5D] cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Chat AC
                  </button>
                  <span className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2.5 py-1 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B]">
                    <Eye className="h-3.5 w-3.5" />
                    Buka
                  </span>
                </div>
              </td>
            </tr>
          );

          const renderShipmentRow = (
            row: MonitoringTicket,
            idx: number,
            isDoneRow = false
          ) => {
            const isSelected =
              drawerQueue !== null &&
              drawerQueue.tickets[drawerQueue.index]?.id === row.id;
            const updateSource = parseTicketUpdateSource(row.updated_by);
            const kendalaParsed = parseKendalaTag(row.kendala);
            return (
              <tr
                key={row.id}
                onClick={() =>
                  setDrawerQueue({
                    tickets: cfg.sectionTickets,
                    index: idx,
                  })
                }
                className={`cursor-pointer transition-colors ${
                  isSelected
                    ? "bg-[#FFD100]/40"
                    : isDoneRow
                      ? "bg-emerald-50/30 opacity-85 hover:bg-[#FFF8D6]"
                      : "hover:bg-[#FFF8D6]"
                }`}
              >
                <td
                  className="whitespace-nowrap px-3.5 py-3 align-top"
                  title={
                    row.jam_history && row.jam_history.length > 0
                      ? `Muncul di pembaruan jam: ${row.jam_history.map(formatJamColon).join(", ")}`
                      : undefined
                  }
                >
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-900 bg-[#FFFDF5] px-2 py-0.5 font-mono text-xs font-black text-zinc-900">
                      <Clock className="h-3 w-3 text-[#00529B]" />
                      {formatJamRange(row.first_jam, row.last_jam, row.jam)}
                    </span>
                    <Badge variant={row.tipe === "DS" ? "info" : "neutral"}>
                      {row.tipe}
                    </Badge>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                    {row.jam_count && row.jam_count > 1 ? (
                      <span className="rounded bg-[#DBEAFE] px-1.5 py-0.5 text-[#00529B]">
                        {row.jam_count}x muncul
                      </span>
                    ) : null}
                    {row.is_in_latest_pull === false && row.latest_pull_jam ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">
                        Hilang di {formatJamColon(row.latest_pull_jam)}
                      </span>
                    ) : null}
                  </div>
                </td>

                <td className="px-3.5 py-3 align-top">
                  <div className="font-black text-zinc-900">
                    {row.nama_ac ?? "-"}
                  </div>
                  {row.no_ac ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setWaChatTanggal(cfg.tanggal);
                        setWaChatTarget({
                          mode: "ticket",
                          cabang: row.cabang ?? "-",
                          namaAc: row.nama_ac ?? "AC",
                          noAc: row.no_ac,
                          namaAm: row.nama_am,
                          noAm: row.no_am,
                          kodeToko: row.kode_toko,
                          namaToko: row.nama_toko,
                          tarikanTerbaru: row.latest_pull_jam ?? row.jam,
                          ticket: row,
                        });
                      }}
                      className="mt-1 inline-flex items-center gap-1 rounded-md border border-zinc-900 bg-[#25D366] px-2 py-0.5 text-[10px] font-black text-zinc-950 hover:bg-[#1EBE5D] cursor-pointer"
                    >
                      <MessageCircle className="h-3 w-3" />
                      Chat AC
                    </button>
                  ) : null}
                </td>

                <td className="px-3.5 py-3 align-top">
                  <div className="font-extrabold text-zinc-900">
                    <span className="font-mono text-[#00529B]">
                      {row.kode_toko ?? "-"}
                    </span>{" "}
                    <span className="font-semibold text-zinc-700">
                      {row.nama_toko ?? ""}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-zinc-500">
                    {row.cabang ?? "-"}
                  </div>
                </td>

                <td className="whitespace-nowrap px-3.5 py-3 align-top">
                  <div className="font-mono text-xs font-black text-zinc-900">
                    {row.shipment}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-zinc-500">
                    {row.status_order_pusat ?? row.nama_konsumen ?? "-"}
                  </div>
                </td>

                <td className="whitespace-nowrap px-3.5 py-3 align-top">
                  <Badge variant={getSlaBadgeVariant(row.sla)}>
                    {row.sla ?? "-"}
                  </Badge>
                </td>

                <td className="whitespace-nowrap px-3.5 py-3 align-top">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant={getStatusBadgeVariant(row.status)}>
                        {row.status}
                      </Badge>
                      {updateSource.kind === "TOKO" ? (
                        <span
                          title={updateSource.raw}
                          className="inline-flex items-center rounded-md border border-emerald-700 bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-900"
                        >
                          Toko
                        </span>
                      ) : updateSource.kind === "AC" ||
                        updateSource.kind === "AM" ? (
                        <span
                          title={updateSource.raw}
                          className="inline-flex items-center rounded-md border border-blue-700 bg-blue-100 px-1.5 py-0.5 text-[10px] font-black text-blue-900"
                        >
                          {updateSource.kind}
                        </span>
                      ) : null}
                    </div>
                    {row.pic ? (
                      <span className="block text-[11px] font-extrabold text-zinc-700">
                        PIC: {row.pic}
                      </span>
                    ) : (
                      <span className="block text-[11px] font-bold text-amber-700">
                        PIC Belum Dipetakan
                      </span>
                    )}
                  </div>
                </td>

                <td className="max-w-[240px] px-3.5 py-3 align-top">
                  <div className="space-y-0.5">
                    {kendalaParsed.tag || row.grouping || row.kondisi_motor ? (
                      <div className="flex flex-wrap items-center gap-1">
                        {kendalaParsed.tag ? (
                          <span
                            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-black ${
                              kendalaParsed.tag === "REQ BATAL"
                                ? "bg-[#E31E24] text-white"
                                : kendalaParsed.tag === "TIDAK BISA POD"
                                  ? "bg-amber-600 text-white"
                                  : kendalaParsed.tag === "AKAN DIKIRIM"
                                    ? "bg-emerald-700 text-white"
                                    : "bg-zinc-200 text-zinc-900"
                            }`}
                          >
                            {kendalaParsed.tag}
                          </span>
                        ) : null}
                        {row.grouping ? (
                          <span
                            title={`Grouping: ${row.grouping}`}
                            className="max-w-[160px] truncate rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700"
                          >
                            {row.grouping}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    {kendalaParsed.cleanText ? (
                      <p
                        className="truncate text-xs font-medium text-zinc-800"
                        title={row.kendala ?? ""}
                      >
                        {kendalaParsed.cleanText}
                      </p>
                    ) : !kendalaParsed.tag ? (
                      <span className="text-xs italic text-zinc-400">
                        Klik untuk isi...
                      </span>
                    ) : null}
                    {row.updated_by ? (
                      <span
                        className={`block truncate text-[10px] font-bold ${
                          updateSource.kind === "TOKO"
                            ? "text-emerald-700"
                            : updateSource.kind === "AC" ||
                                updateSource.kind === "AM"
                              ? "text-[#00529B]"
                              : "text-zinc-400"
                        }`}
                        title={row.updated_by}
                      >
                        Oleh {row.updated_by}
                      </span>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          };

          const renderDoneToggleRow = (
            colSpan: number,
            doneCount: number,
            labelUnit: string
          ) => {
            if (doneCount === 0) return null;
            return (
              <tr
                onClick={toggleDoneRows}
                className="cursor-pointer bg-emerald-50/80 transition-colors hover:bg-emerald-100"
              >
                <td colSpan={colSpan} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-black text-emerald-950">
                    <span className="inline-flex items-center gap-1.5">
                      {isDoneOpen ? (
                        <ChevronDown className="h-4 w-4 text-emerald-700" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-emerald-700" />
                      )}
                      <span>
                        Sudah Diselesaikan ({doneCount} {labelUnit})
                      </span>
                    </span>
                    <span className="rounded-md border border-emerald-700 bg-white px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                      {isDoneOpen ? "Sembunyikan" : "Klik untuk Lihat"}
                    </span>
                  </div>
                </td>
              </tr>
            );
          };

          return (
            <div className="overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[3px_3px_0px_#18181B]">
              {/* Header Bar Minimalis per Hari (Klik untuk Buka / Tutup) */}
              <button
                type="button"
                onClick={cfg.onToggle}
                className={`flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                  cfg.isYesterday
                    ? "bg-[#FFF8D6] hover:bg-[#FEF08A]"
                    : "bg-[#FFFDF5] hover:bg-[#FFF8D6]"
                } ${cfg.isOpen ? "border-b-2 border-zinc-900" : ""}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {cfg.isOpen ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#00529B]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" />
                  )}
                  <span className="text-xs font-black uppercase tracking-wide text-zinc-900 sm:text-sm">
                    {cfg.title}
                  </span>
                  <span className="text-xs font-bold text-zinc-500">
                    ({formatTanggalIndo(cfg.tanggal)})
                  </span>
                  {cfg.sectionLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00529B]" />
                  ) : cfg.sectionNotLoadedYet ? (
                    <Badge variant="neutral">Klik untuk memuat</Badge>
                  ) : (
                    <>
                      <Badge variant="info">
                        {cfg.sectionTotalCount.toLocaleString("id-ID")}{" "}
                        {unitLabel}
                      </Badge>
                      {cfg.sectionPendingGlobal > 0 ? (
                        <Badge variant="warning">
                          {cfg.sectionPendingGlobal.toLocaleString("id-ID")}{" "}
                          pending
                        </Badge>
                      ) : null}
                    </>
                  )}
                </div>

                <span className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-[11px] font-extrabold text-zinc-900">
                  {cfg.isOpen ? "Tutup" : "Buka Data"}
                </span>
              </button>

              {cfg.isOpen ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-[#FFFDF5] px-4 py-2 text-xs font-bold text-zinc-700">
                    <div className="flex items-center gap-2">
                      {cfg.sectionLoading ? (
                        <span className="inline-flex items-center gap-1.5 text-[#00529B]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Memuat data {unitLabel}...
                        </span>
                      ) : (
                        <span>
                          Menampilkan <strong>{secStart}</strong>&ndash;
                          <strong>{secEnd}</strong> dari{" "}
                          <strong>
                            {cfg.sectionTotalCount.toLocaleString("id-ID")}
                          </strong>{" "}
                          {unitLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`page-size-${cfg.tanggal}`}
                        className="text-zinc-500"
                      >
                        Baris per halaman:
                      </label>
                      <select
                        id={`page-size-${cfg.tanggal}`}
                        value={pageSize}
                        onChange={(e) => {
                          setPage(1);
                          setYesterdayPage(1);
                          setDrawerQueue(null);
                          setPageSize(Number(e.target.value));
                        }}
                        className="h-8 rounded-md border-2 border-zinc-900 bg-white px-2 text-xs font-bold text-zinc-900"
                      >
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                      </select>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    {viewMode === "ac" ? (
                      <table className="min-w-full divide-y divide-zinc-200 text-left text-xs sm:text-sm">
                        <thead className="bg-zinc-900 text-xs font-black uppercase tracking-wide text-white">
                          <tr>
                            <th className="px-4 py-3">Area Coordinator (AC)</th>
                            <th className="px-4 py-3">Cabang</th>
                            <th className="px-4 py-3">Jumlah Toko</th>
                            <th className="px-4 py-3">Total Shipment</th>
                            <th className="px-4 py-3">Pending / Selesai</th>
                            <th className="px-4 py-3">SLA Terberat</th>
                            <th className="px-4 py-3">PIC</th>
                            <th className="px-4 py-3 text-right">Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 bg-white">
                          {cfg.sectionAcRows.length === 0 ? (
                            <EmptyTableRow
                              colSpan={8}
                              loading={cfg.sectionLoading}
                              currentTanggal={cfg.tanggal}
                              latestAvailableDate={
                                cfg.isYesterday ? null : latestAvailableDate
                              }
                              onSelectDate={(tgl) =>
                                handleFiltersChange({ tanggal: tgl })
                              }
                              onReset={handleResetFilters}
                            />
                          ) : (
                            <>
                              {activeAcRows.map((row) => renderAcRow(row))}
                              {renderDoneToggleRow(8, doneAcRows.length, "AC")}
                              {isDoneOpen &&
                                doneAcRows.map((row) => renderAcRow(row, true))}
                            </>
                          )}
                        </tbody>
                      </table>
                    ) : viewMode === "store" ? (
                      <table className="min-w-full divide-y divide-zinc-200 text-left text-xs sm:text-sm">
                        <thead className="bg-zinc-900 text-xs font-black uppercase tracking-wide text-white">
                          <tr>
                            <th className="px-4 py-3">Toko &amp; Cabang</th>
                            <th className="px-4 py-3">AC / AM</th>
                            <th className="px-4 py-3">Total Shipment</th>
                            <th className="px-4 py-3">Pending / Selesai</th>
                            <th className="px-4 py-3">SLA Terberat</th>
                            <th className="px-4 py-3">PIC</th>
                            <th className="px-4 py-3 text-right">Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 bg-white">
                          {cfg.sectionStoreRows.length === 0 ? (
                            <EmptyTableRow
                              colSpan={7}
                              loading={cfg.sectionLoading}
                              currentTanggal={cfg.tanggal}
                              latestAvailableDate={
                                cfg.isYesterday ? null : latestAvailableDate
                              }
                              onSelectDate={(tgl) =>
                                handleFiltersChange({ tanggal: tgl })
                              }
                              onReset={handleResetFilters}
                            />
                          ) : (
                            <>
                              {activeStoreRows.map((row) =>
                                renderStoreRow(row)
                              )}
                              {renderDoneToggleRow(
                                7,
                                doneStoreRows.length,
                                "toko"
                              )}
                              {isDoneOpen &&
                                doneStoreRows.map((row) =>
                                  renderStoreRow(row, true)
                                )}
                            </>
                          )}
                        </tbody>
                      </table>
                    ) : (
                      <table className="min-w-full divide-y divide-zinc-200 text-left text-xs sm:text-sm">
                        <thead className="bg-zinc-900 text-xs font-black uppercase tracking-wide text-white">
                          <tr>
                            <th className="px-3.5 py-3">Jam Muncul</th>
                            <th className="px-3.5 py-3">
                              Area Coordinator (AC)
                            </th>
                            <th className="px-3.5 py-3">
                              Kode Toko &amp; Cabang
                            </th>
                            <th className="px-3.5 py-3">Shipment</th>
                            <th className="px-3.5 py-3">SLA</th>
                            <th className="px-3.5 py-3">PIC &amp; Status</th>
                            <th className="px-3.5 py-3">Kendala</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 bg-white">
                          {cfg.sectionTickets.length === 0 ? (
                            <EmptyTableRow
                              colSpan={7}
                              loading={cfg.sectionLoading}
                              currentTanggal={cfg.tanggal}
                              latestAvailableDate={
                                cfg.isYesterday ? null : latestAvailableDate
                              }
                              onSelectDate={(tgl) =>
                                handleFiltersChange({ tanggal: tgl })
                              }
                              onReset={handleResetFilters}
                            />
                          ) : (
                            <>
                              {activeShipmentRows.map(({ row, idx }) =>
                                renderShipmentRow(row, idx)
                              )}
                              {renderDoneToggleRow(
                                7,
                                doneShipmentRows.length,
                                "shipment"
                              )}
                              {isDoneOpen &&
                                doneShipmentRows.map(({ row, idx }) =>
                                  renderShipmentRow(row, idx, true)
                                )}
                            </>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Pagination Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-zinc-900 bg-[#FFFDF5] px-4 py-3 text-xs">
                    <span className="font-bold text-zinc-700">
                      Halaman <strong>{cfg.sectionPage}</strong> dari{" "}
                      <strong>
                        {cfg.sectionTotalPages.toLocaleString("id-ID")}
                      </strong>
                    </span>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={cfg.sectionPage <= 1 || cfg.sectionLoading}
                        onClick={() => {
                          setDrawerQueue(null);
                          cfg.onPageChange(Math.max(1, cfg.sectionPage - 1));
                        }}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Sebelumnya
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        disabled={
                          cfg.sectionPage >= cfg.sectionTotalPages ||
                          cfg.sectionLoading
                        }
                        onClick={() => {
                          setDrawerQueue(null);
                          cfg.onPageChange(
                            Math.min(cfg.sectionTotalPages, cfg.sectionPage + 1)
                          );
                        }}
                      >
                        Berikutnya
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          );
        };

        return (
          <div className="space-y-4">
            {renderDaySection({
              title:
                filters.tanggal === initialData.tanggal
                  ? "Data Hari Ini"
                  : "Data Tanggal Terpilih",
              tanggal: filters.tanggal,
              isOpen: openMainDay,
              onToggle: () => setOpenMainDay((v) => !v),
              sectionLoading: loading,
              sectionAcRows: acRows,
              sectionStoreRows: storeRows,
              sectionTickets: tickets,
              sectionTotalCount: totalCount,
              sectionPage: page,
              sectionTotalPages: totalPages,
              sectionLatestPullJam: latestPullJam,
              sectionPendingGlobal: totalPendingGlobal,
              onPageChange: (nextPage) => setPage(nextPage),
            })}

            {(!yesterdayLoaded || yesterdayTotalCount > 0 || yesterdayLoading || openYesterday) &&
              renderDaySection({
                title: "Data Kemarin",
                tanggal: yesterdayDate,
                isOpen: openYesterday,
                onToggle: () => setOpenYesterday((v) => !v),
                sectionLoading: yesterdayLoading,
                sectionAcRows: yesterdayAcRows,
                sectionStoreRows: yesterdayStoreRows,
                sectionTickets: yesterdayTickets,
                sectionTotalCount: yesterdayTotalCount,
                sectionPage: yesterdayPage,
                sectionTotalPages: yesterdayTotalPages,
                sectionLatestPullJam: yesterdayLatestPullJam,
                sectionPendingGlobal: yesterdayPendingGlobal,
                onPageChange: (nextPage) => setYesterdayPage(nextPage),
                isYesterday: true,
                sectionNotLoadedYet: !yesterdayLoaded && !yesterdayLoading,
              })}
          </div>
        );
      })()}

      {/* Popup Detail AC / Toko */}
      <GroupDetailModal
        target={selectedGroup}
        filters={
          selectedGroupTanggal
            ? { ...filters, tanggal: selectedGroupTanggal }
            : filters
        }
        hideSampaiTujuan={hideSampaiTujuan}
        refreshTrigger={groupRefreshTrigger}
        onClose={() => {
          setSelectedGroup(null);
          setSelectedGroupTanggal(null);
        }}
        onSelectTicketForEdit={(ticket, siblings) => {
          const idx = siblings.findIndex((s) => s.id === ticket.id);
          setDrawerQueue({
            tickets: siblings,
            index: idx >= 0 ? idx : 0,
          });
        }}
        onOpenWaChat={(waTarget) => {
          setWaChatTanggal(selectedGroupTanggal ?? filters.tanggal);
          setWaChatTarget(waTarget);
        }}
      />

      {/* Slide-Over Edit Drawer */}
      <TicketEditDrawer
        ticket={activeTicket}
        dropdowns={initialData.dropdowns}
        hasNextTicket={
          drawerQueue !== null &&
          drawerQueue.index + 1 < drawerQueue.tickets.length
        }
        onClose={() => setDrawerQueue(null)}
        onSaved={handleTicketSaved}
        onOpenWaChat={(waTarget) => {
          setWaChatTanggal(waTarget.ticket?.tanggal ?? filters.tanggal);
          setWaChatTarget(waTarget);
        }}
      />

      {/* Modal Chat WA Langsung ke AC + Editor Template */}
      <WaChatModal
        target={waChatTarget}
        filters={
          waChatTanggal ? { ...filters, tanggal: waChatTanggal } : filters
        }
        hideSampaiTujuan={hideSampaiTujuan}
        userName={userName}
        picDisplayName={picDisplayName}
        picOfficePhone={picOfficePhone}
        picSignature={picSignature}
        onClose={() => setWaChatTarget(null)}
      />
    </div>
  );
}

function EmptyTableRow({
  colSpan,
  loading,
  currentTanggal,
  latestAvailableDate,
  onSelectDate,
  onReset,
}: {
  colSpan: number;
  loading: boolean;
  currentTanggal: string;
  latestAvailableDate: string | null;
  onSelectDate: (tanggal: string) => void;
  onReset: () => void;
}) {
  if (loading) {
    return (
      <tr>
        <td colSpan={colSpan} className="px-6 py-12 text-center">
          <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#00529B]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat data monitoring...
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td colSpan={colSpan} className="px-6 py-12 text-center">
        <p className="text-sm font-extrabold text-zinc-800">
          Tidak ada data yang cocok dengan filter tanggal{" "}
          <span className="text-[#00529B]">
            {formatTanggalIndo(currentTanggal)}
          </span>
          .
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {latestAvailableDate && latestAvailableDate !== currentTanggal ? (
            <Button
              size="sm"
              onClick={() => onSelectDate(latestAvailableDate)}
            >
              <CalendarClock className="h-4 w-4" />
              Lihat Data Terbaru ({formatTanggalIndo(latestAvailableDate)})
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={onReset}>
            Reset Filter
          </Button>
          <Link href="/upload/" prefetch={false}>
            <Button variant="outline" size="sm">
              Upload Data
            </Button>
          </Link>
        </div>
      </td>
    </tr>
  );
}
