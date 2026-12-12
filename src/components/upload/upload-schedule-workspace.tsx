"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Award,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  GripVertical,
  History,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Paintbrush,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Sun,
  Sunset,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FriendlyError } from "@/lib/error-messages";
import {
  buildCalendarWeeks,
  copyScheduleCalendarAsImage,
  downloadScheduleCalendarAsImage,
} from "@/lib/schedule-image-export";
import { formatTanggalIndo, getTodayDateWIB } from "@/lib/utils";
import type {
  UploadActivityLogItem,
  UploadScheduleMember,
  UploadSchedulePayload,
  UserRole,
} from "@/types/database";

interface UploadScheduleWorkspaceProps {
  userRole: UserRole;
  currentUserName: string;
}

type SubView = "schedule" | "compliance" | "logs";

interface DragPayload {
  tanggal: string;
  shiftCode: "PAGI" | "SIANG";
  picNama: string;
}

const WEEKDAY_LABELS = [
  { short: "Senin", weekend: false },
  { short: "Selasa", weekend: false },
  { short: "Rabu", weekend: false },
  { short: "Kamis", weekend: false },
  { short: "Jumat", weekend: false },
  { short: "Sabtu", weekend: true },
  { short: "Minggu", weekend: true },
] as const;

function currentMonthWib(): string {
  return getTodayDateWIB().slice(0, 7);
}

function shiftMonth(ym: string, delta: number): string {
  const [yRaw, mRaw] = ym.split("-");
  const y = Number(yRaw);
  const m = Number(mRaw);
  if (!y || !m) return currentMonthWib();
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthTitleIndo(ym: string): string {
  const [yRaw, mRaw] = ym.split("-");
  const y = Number(yRaw);
  const m = Number(mRaw);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

function formatWibTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

function formatWibClockOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

function statusMeta(status: string): {
  label: string;
  className: string;
} {
  switch (status) {
    case "PATUH":
      return {
        label: "Sesuai Jadwal",
        className: "border-emerald-800 bg-emerald-100 text-emerald-950",
      };
    case "SUDAH_UPDATE":
      return {
        label: "Sudah Update",
        className: "border-teal-800 bg-teal-100 text-teal-950",
      };
    case "MINIM":
      return {
        label: "Kurang Rutin (1x)",
        className: "border-amber-800 bg-amber-100 text-amber-950",
      };
    case "DIGANTIKAN":
      return {
        label: "Dibantu PIC Lain",
        className: "border-purple-800 bg-purple-100 text-purple-950",
      };
    case "KELEWAT":
      return {
        label: "Kelewat (0x)",
        className: "border-[#9F1239] bg-[#FFE4E6] text-[#9F1239]",
      };
    case "SEDANG_SHIFT":
      return {
        label: "Shift Berjalan",
        className: "border-[#00529B] bg-[#DBEAFE] text-[#003B73]",
      };
    case "ADA_UPLOAD_TANPA_JADWAL":
      return {
        label: "Upload Tanpa Jadwal",
        className: "border-indigo-700 bg-indigo-50 text-indigo-900",
      };
    case "KOSONG":
    case "BELUM_DIATUR":
      return {
        label: "Belum Diatur",
        className: "border-zinc-300 bg-zinc-100 text-zinc-500",
      };
    default:
      return {
        label: "Terjadwal",
        className: "border-zinc-300 bg-zinc-50 text-zinc-700",
      };
  }
}

function ratingMeta(rating: string): {
  label: string;
  className: string;
} {
  switch (rating) {
    case "RAJIN":
      return {
        label: "Konsisten / Rajin",
        className: "border-emerald-900 bg-emerald-600 text-white",
      };
    case "BAIK":
      return {
        label: "Baik",
        className: "border-teal-800 bg-teal-100 text-teal-950",
      };
    case "JARANG":
      return {
        label: "Jarang / Kurang Rutin",
        className: "border-amber-800 bg-amber-200 text-amber-950",
      };
    case "SERING_KELEWAT":
      return {
        label: "Sering Kelewat",
        className: "border-[#9F1239] bg-[#E31E24] text-white",
      };
    default:
      return {
        label: "Belum Mulai",
        className: "border-zinc-400 bg-zinc-100 text-zinc-700",
      };
  }
}

function shiftStatusDot(status: string): string | null {
  if (status === "PATUH" || status === "SUDAH_UPDATE") return "bg-emerald-500";
  if (status === "KELEWAT") return "bg-[#E31E24]";
  if (status === "MINIM") return "bg-amber-500";
  if (status === "DIGANTIKAN") return "bg-purple-600";
  return null;
}

export function UploadScheduleWorkspace({
  userRole,
  currentUserName,
}: UploadScheduleWorkspaceProps) {
  const isAdmin = userRole === "super_admin";
  const currentUserUpper = currentUserName.trim().toUpperCase();

  const [month, setMonth] = useState<string>(() => currentMonthWib());
  const [payload, setPayload] = useState<UploadSchedulePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [subView, setSubView] = useState<SubView>("schedule");
  const [filterPic, setFilterPic] = useState<string>("ALL");
  const [isFullMode, setIsFullMode] = useState(false);
  const sheetContainerRef = useRef<HTMLDivElement | null>(null);
  const [fullHeight, setFullHeight] = useState<number | null>(null);

  // Modal Detail Riwayat Update PIC per Tanggal
  const [selectedDetailDate, setSelectedDetailDate] = useState<string | null>(
    null
  );

  // Salin / Unduh Gambar HD Jadwal
  const [copyingImage, setCopyingImage] = useState(false);
  const [copiedImageDone, setCopiedImageDone] = useState(false);

  // Admin Collapsible Panels
  const [showRosterPanel, setShowRosterPanel] = useState(false);
  const [showGenerateBox, setShowGenerateBox] = useState(false);

  // Admin Drag & Drop tukar jadwal antar shift + drag PIC langsung ke hari/shift
  const [draggingSlot, setDraggingSlot] = useState<DragPayload | null>(null);
  const [draggingMember, setDraggingMember] = useState<{
    nama: string;
    kategori: string;
  } | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Edit Instan Tanpa Popup: Klik slot langsung ubah, Mode Kuas Cepat, & Tukar 2 Slot
  const [inlineEditingSlot, setInlineEditingSlot] = useState<{
    tanggal: string;
    shiftCode: "PAGI" | "SIANG";
  } | null>(null);
  const [quickBrushPic, setQuickBrushPic] = useState<string | null>(null);
  const [swapSlotMode, setSwapSlotMode] = useState(false);
  const [swapFirstSlot, setSwapFirstSlot] = useState<DragPayload | null>(null);

  // Modal Pertukaran / Penggantian PIC Berhalangan (1 hari / rentang tanggal)
  const [showPicSwapModal, setShowPicSwapModal] = useState(false);
  const [picSwapMode, setPicSwapMode] = useState<"REPLACE" | "SWAP">("REPLACE");
  const [picSwapA, setPicSwapA] = useState("");
  const [picSwapB, setPicSwapB] = useState("");
  const [picSwapStart, setPicSwapStart] = useState(() => getTodayDateWIB());
  const [picSwapEnd, setPicSwapEnd] = useState(() => getTodayDateWIB());
  const [picSwapShift, setPicSwapShift] = useState<"ALL" | "PAGI" | "SIANG">(
    "ALL"
  );

  // Form Tambah PIC / Anak Magang
  const [showAddMember, setShowAddMember] = useState(false);
  const [newNama, setNewNama] = useState("");
  const [newUserId, setNewUserId] = useState("");
  const [newKategori, setNewKategori] = useState<"PIC" | "MAGANG">("MAGANG");
  const [newActiveFrom, setNewActiveFrom] = useState<string>(() =>
    getTodayDateWIB()
  );
  const [newAutoRebalance, setNewAutoRebalance] = useState(true);

  // Modal Keluar Tengah Bulan
  const [deactivatingMember, setDeactivatingMember] =
    useState<UploadScheduleMember | null>(null);
  const [deactivateDate, setDeactivateDate] = useState<string>(() =>
    getTodayDateWIB()
  );
  const [deactivateClearFuture, setDeactivateClearFuture] = useState(true);
  const [deactivateRebalance, setDeactivateRebalance] = useState(true);

  // Generate Jadwal Adil
  const [genFromDate, setGenFromDate] = useState<string>(() =>
    getTodayDateWIB()
  );
  const [genOverwrite, setGenOverwrite] = useState(false);

  const fetchSchedule = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/upload/schedule?month=${encodeURIComponent(month)}`,
          { cache: "no-cache" }
        );
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setError(
            data.error ?? {
              title: "Gagal Memuat Jadwal Upload",
              reason: "Server belum mengembalikan data jadwal piket.",
              action: "Muat ulang halaman.",
            }
          );
          return;
        }
        setPayload(data as UploadSchedulePayload);
      } catch {
        setError({
          title: "Koneksi Terputus",
          reason: "Gagal mengambil jadwal piket upload PIC.",
          action: "Cek internet lalu klik Muat Ulang.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [month]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void fetchSchedule();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchSchedule]);

  useEffect(() => {
    if (!isFullMode) return;
    function measure() {
      const el = sheetContainerRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      setFullHeight(Math.max(420, Math.floor(window.innerHeight - top - 16)));
    }
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (selectedDetailDate) setSelectedDetailDate(null);
        else setIsFullMode(false);
      }
    }
    window.addEventListener("keydown", onEsc);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", onEsc);
    };
  }, [isFullMode, selectedDetailDate]);

  const members = useMemo(() => payload?.members ?? [], [payload]);
  const dailyRows = useMemo(() => payload?.dailyRows ?? [], [payload]);
  const complianceRows = useMemo(
    () => payload?.complianceByPic ?? [],
    [payload]
  );
  const activityLogs = useMemo(() => payload?.activityLogs ?? [], [payload]);

  const calendarWeeks = useMemo(
    () => buildCalendarWeeks(dailyRows),
    [dailyRows]
  );

  const logsByDate = useMemo(() => {
    const map = new Map<string, UploadActivityLogItem[]>();
    for (const log of activityLogs) {
      const arr = map.get(log.tanggal) ?? [];
      arr.push(log);
      map.set(log.tanggal, arr);
    }
    return map;
  }, [activityLogs]);

  // Ringkasan cepat tiap PIC untuk pil "Sorot Jadwal Saya"
  const picQuickStats = useMemo(() => {
    const map = new Map<
      string,
      { nama: string; pagi: number; siang: number; total: number }
    >();

    for (const m of members) {
      const k = m.nama.trim().toUpperCase();
      if (!k) continue;
      if (!map.has(k)) {
        map.set(k, { nama: k, pagi: 0, siang: 0, total: 0 });
      }
    }

    for (const d of dailyRows) {
      if (d.pagiPic?.trim()) {
        const k = d.pagiPic.trim().toUpperCase();
        const cur = map.get(k) ?? { nama: k, pagi: 0, siang: 0, total: 0 };
        cur.pagi += 1;
        cur.total += 1;
        map.set(k, cur);
      }
      if (d.siangPic?.trim()) {
        const k = d.siangPic.trim().toUpperCase();
        const cur = map.get(k) ?? { nama: k, pagi: 0, siang: 0, total: 0 };
        cur.siang += 1;
        cur.total += 1;
        map.set(k, cur);
      }
    }

    return Array.from(map.values())
      .filter((x) => x.total > 0 || x.nama === currentUserUpper)
      .sort((a, b) => {
        if (a.nama === currentUserUpper) return -1;
        if (b.nama === currentUserUpper) return 1;
        return a.nama.localeCompare(b.nama);
      });
  }, [members, dailyRows, currentUserUpper]);

  const hasMyScheduleOption = useMemo(
    () =>
      Boolean(currentUserUpper) &&
      picQuickStats.some((p) => p.nama === currentUserUpper),
    [picQuickStats, currentUserUpper]
  );

  // Daftar tanggal spesifik saat user memilih 1 PIC ("Jadwal Saya" atau nama PIC lain)
  const focusedPicShifts = useMemo(() => {
    if (filterPic === "ALL") return [];
    const target = filterPic.trim().toUpperCase();
    const list: Array<{
      tanggal: string;
      dayNum: number;
      dayShort: string;
      shift: "PAGI" | "SIANG";
      isToday: boolean;
      status: string;
    }> = [];
    for (const d of dailyRows) {
      if (d.pagiPic?.trim().toUpperCase() === target) {
        list.push({
          tanggal: d.tanggal,
          dayNum: d.dayNum,
          dayShort: d.dayShort,
          shift: "PAGI",
          isToday: d.isToday,
          status: d.pagiStatus,
        });
      }
      if (d.siangPic?.trim().toUpperCase() === target) {
        list.push({
          tanggal: d.tanggal,
          dayNum: d.dayNum,
          dayShort: d.dayShort,
          shift: "SIANG",
          isToday: d.isToday,
          status: d.siangStatus,
        });
      }
    }
    return list;
  }, [dailyRows, filterPic]);

  const selectedDayRow = useMemo(
    () =>
      selectedDetailDate
        ? dailyRows.find((r) => r.tanggal === selectedDetailDate) ?? null
        : null,
    [dailyRows, selectedDetailDate]
  );

  const selectedDayLogs = useMemo(
    () =>
      selectedDetailDate ? logsByDate.get(selectedDetailDate) ?? [] : [],
    [logsByDate, selectedDetailDate]
  );

  const selectedDayIndex = useMemo(
    () =>
      selectedDetailDate
        ? dailyRows.findIndex((r) => r.tanggal === selectedDetailDate)
        : -1,
    [dailyRows, selectedDetailDate]
  );

  function selectableMembersForDate(dateStr: string): UploadScheduleMember[] {
    return members.filter((m) => {
      if (dateStr < m.activeFrom) return false;
      if (m.inactiveFrom && dateStr >= m.inactiveFrom) return false;
      return m.isActive || Boolean(m.inactiveFrom);
    });
  }

  async function assignShift(
    tanggal: string,
    shiftCode: "PAGI" | "SIANG",
    picNama: string
  ) {
    if (!isAdmin) return;
    setError(null);
    setNotice(null);
    const key = `${tanggal}:${shiftCode}`;
    setBusyKey(key);
    try {
      const selectedMember = members.find(
        (m) => m.nama.toUpperCase() === picNama.toUpperCase()
      );
      const res = await fetch("/api/upload/schedule/assignments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign",
          tanggal,
          shiftCode,
          picNama,
          picKategori: selectedMember?.kategori ?? "PIC",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Mengubah Jadwal",
            reason: "Terjadi kesalahan saat menyimpan jadwal.",
            action: "Coba lagi.",
          }
        );
        return;
      }
      setNotice(
        picNama
          ? `Jadwal ${tanggal} (Shift ${shiftCode === "PAGI" ? "Pagi" : "Siang"}) diatur ke ${picNama}.`
          : `Slot ${tanggal} (Shift ${shiftCode === "PAGI" ? "Pagi" : "Siang"}) dikosongkan.`
      );
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function swapShifts(
    from: DragPayload,
    toTanggal: string,
    toShift: "PAGI" | "SIANG"
  ) {
    if (!isAdmin) return;
    if (from.tanggal === toTanggal && from.shiftCode === toShift) return;
    setError(null);
    setNotice(null);
    setBusyKey(`swap:${toTanggal}:${toShift}`);
    try {
      const res = await fetch("/api/upload/schedule/assignments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "swap",
          fromTanggal: from.tanggal,
          fromShift: from.shiftCode,
          toTanggal,
          toShift,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Menukar Jadwal",
            reason: "Gagal menukar posisi jadwal PIC.",
            action: "Coba seret ulang atau ubah dari modal tanggal.",
          }
        );
        return;
      }
      setNotice(
        `Jadwal ${from.picNama} (${from.tanggal} ${from.shiftCode}) ditukar ke ${toTanggal} (${toShift}).`
      );
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
      setDraggingSlot(null);
      setDragOverTarget(null);
    }
  }

  async function handleBulkPicSwapOrReplace(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    if (!picSwapA || !picSwapB) {
      setError({
        title: "Pilih Kedua PIC",
        reason: "Pilih PIC asal dan PIC pengganti/pasangan tukar terlebih dahulu.",
        action: "Lengkapi kedua dropdown PIC lalu klik Terapkan.",
      });
      return;
    }
    if (picSwapA.toUpperCase() === picSwapB.toUpperCase()) {
      setError({
        title: "PIC Tidak Boleh Sama",
        reason: "PIC asal dan PIC pengganti harus berbeda.",
        action: "Pilih nama PIC yang berbeda.",
      });
      return;
    }

    setError(null);
    setNotice(null);
    setBusyKey("swap-pic");
    try {
      const res = await fetch("/api/upload/schedule/assignments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "swap_pic",
          swapMode: picSwapMode,
          picA: picSwapA,
          picB: picSwapB,
          startDate: picSwapStart,
          endDate: picSwapEnd || picSwapStart,
          shiftFilter: picSwapShift,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Menukar Jadwal PIC",
            reason: "Terjadi kendala saat memperbarui jadwal.",
            action: "Periksa rentang tanggal lalu coba lagi.",
          }
        );
        return;
      }
      const affected = Number(data.affectedCount ?? 0);
      setShowPicSwapModal(false);
      setNotice(
        picSwapMode === "REPLACE"
          ? `Berhasil mengganti ${affected} slot jadwal ${picSwapA} → ${picSwapB} (${picSwapStart} s/d ${picSwapEnd || picSwapStart}).`
          : `Berhasil menukar ${affected} slot jadwal antara ${picSwapA} ↔ ${picSwapB} (${picSwapStart} s/d ${picSwapEnd || picSwapStart}).`
      );
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCopyAsImage() {
    if (!payload) return;
    setCopyingImage(true);
    setError(null);
    try {
      const res = await copyScheduleCalendarAsImage({
        month,
        dailyRows,
        highlightPic: filterPic !== "ALL" ? filterPic : null,
      });
      if (res === "copied") {
        setCopiedImageDone(true);
        setNotice(
          "Gambar kalender HD (3360px) tersalin ke clipboard! Tekan Ctrl+V di grup WhatsApp."
        );
        window.setTimeout(() => setCopiedImageDone(false), 2600);
      } else {
        setNotice(
          "Browser membatasi salin gambar otomatis — file PNG HD jadwal langsung diunduh."
        );
      }
    } catch {
      setError({
        title: "Gagal Membuat Gambar Jadwal",
        reason: "Terjadi kendala saat merender gambar HD jadwal.",
        action: "Coba klik Unduh PNG atau muat ulang halaman.",
      });
    } finally {
      setCopyingImage(false);
    }
  }

  async function handleDownloadPng() {
    if (!payload) return;
    setCopyingImage(true);
    try {
      await downloadScheduleCalendarAsImage({
        month,
        dailyRows,
        highlightPic: filterPic !== "ALL" ? filterPic : null,
      });
      setNotice(
        `Gambar PNG HD jadwal ${formatMonthTitleIndo(month)} berhasil diunduh.`
      );
    } finally {
      setCopyingImage(false);
    }
  }

  async function handleGenerateFair(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setError(null);
    setNotice(null);
    setBusyKey("generate");
    try {
      const res = await fetch("/api/upload/schedule/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month,
          fromDate: genFromDate || payload?.startDate,
          overwriteExisting: genOverwrite,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Membuat Jadwal Adil",
            reason: "Periksa daftar peserta aktif bulan ini.",
            action: "Pastikan minimal ada 1 PIC atau Anak Magang aktif.",
          }
        );
        return;
      }
      setShowGenerateBox(false);
      setNotice(
        `Berhasil menyusun jadwal adil untuk ${data.updatedSlots} slot mulai ${data.fromDate} s/d ${data.endDate}.`
      );
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !newNama.trim()) return;
    setError(null);
    setNotice(null);
    setBusyKey("add-member");
    try {
      const res = await fetch("/api/upload/schedule/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          userId: newUserId || null,
          nama: newNama.trim(),
          kategori: newKategori,
          activeFrom: newActiveFrom || payload?.todayWib,
          autoRebalance: newAutoRebalance,
          month,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Menambah Peserta",
            reason: "Periksa nama dan tanggal masuk peserta.",
            action: "Coba lagi.",
          }
        );
        return;
      }
      setNewNama("");
      setNewUserId("");
      setShowAddMember(false);
      setNotice(
        `${data.nama} ditambahkan ke roster upload (${
          newAutoRebalance
            ? "jadwal sisa bulan otomatis diseimbangkan"
            : "siap dijadwalkan manual"
        }).`
      );
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeactivateMidMonth(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !deactivatingMember) return;
    setError(null);
    setNotice(null);
    setBusyKey(`deact:${deactivatingMember.id}`);
    try {
      const res = await fetch("/api/upload/schedule/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deactivate",
          id: deactivatingMember.id,
          effectiveDate: deactivateDate,
          clearFutureSchedules: deactivateClearFuture,
          autoRebalance: deactivateRebalance,
          month,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Menonaktifkan Peserta",
            reason: "Terjadi kesalahan saat menghapus jadwal sisa bulan.",
            action: "Coba lagi.",
          }
        );
        return;
      }
      const targetName = deactivatingMember.nama;
      setDeactivatingMember(null);
      setNotice(
        `${targetName} dinonaktifkan mulai ${deactivateDate} (histori sebelumnya tetap tersimpan${
          deactivateRebalance
            ? ", slot kosong otomatis dibagi adil ke peserta lain"
            : ""
        }).`
      );
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteMember(member: UploadScheduleMember) {
    if (!isAdmin) return;
    if (
      !window.confirm(
        `Hapus "${member.nama}" dari daftar peserta piket? Jadwal mendatangnya mulai hari ini akan dibersihkan, sedangkan histori log upload lama tetap aman.`
      )
    ) {
      return;
    }
    setBusyKey(`del:${member.id}`);
    try {
      const res = await fetch("/api/upload/schedule/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete",
          id: member.id,
          effectiveDate: payload?.todayWib,
          clearFutureSchedules: true,
          autoRebalance: false,
          month,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Menghapus Peserta",
            reason: "Tidak dapat menghapus peserta ini.",
            action: "Coba lagi.",
          }
        );
        return;
      }
      setNotice(`${member.nama} dihapus dari roster piket upload.`);
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSyncUsers() {
    if (!isAdmin) return;
    setBusyKey("sync-users");
    try {
      const res = await fetch("/api/upload/schedule/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_users" }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setNotice(
          data.addedCount > 0
            ? `Berhasil menyinkronkan ${data.addedCount} akun PIC aktif ke roster piket.`
            : "Semua akun PIC aktif sudah ada di roster."
        );
        await fetchSchedule({ silent: true });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleExportExcel() {
    if (!payload) return;
    const XLSX = await import("xlsx");

    const wb = XLSX.utils.book_new();

    const sheet1Rows = complianceRows.map((c) => ({
      "Nama PIC / Magang": c.nama,
      Region: c.regionLabel ?? "-",
      Kategori: c.kategori,
      Status: c.isActive ? "Aktif" : "Keluar / Nonaktif",
      "Masuk Mulai": c.activeFrom ?? "-",
      "Keluar Mulai": c.inactiveFrom ?? "-",
      "Jadwal Pagi": c.jadwalPagiBulan,
      "Jadwal Siang": c.jadwalSiangBulan,
      "Total Jadwal Bulan": c.jadwalTotalBulan,
      "Shift Sudah Berlalu": c.jadwalElapsed,
      "Shift Terlaksana": c.terlaksanaCount,
      "Lengkap (>=2x)": c.lengkapCount,
      "Kurang Rutin (1x)": c.minimCount,
      "Kelewat (0x)": c.kelewatCount,
      "Total Upload Sesuai Jadwal": c.totalUploadSesuai,
      "Total Upload Bantu Shift Lain": c.totalUploadBantu,
      "Total Baris Data Diupload": c.totalRowsUploaded,
      "Kepatuhan (%)": c.compliancePct,
      Penilaian: c.ratingLabel,
    }));
    const ws1 = XLSX.utils.json_to_sheet(sheet1Rows);
    XLSX.utils.book_append_sheet(wb, ws1, "Rekap Kepatuhan PIC");

    const sheet2Rows = dailyRows.map((d) => ({
      Tanggal: d.tanggal,
      Hari: d.dayShort,
      "PIC Shift Pagi": d.pagiPic ?? "-",
      "Status Pagi": statusMeta(d.pagiStatus).label,
      "Upload Pagi (Sesuai/Bantu)": `${d.pagiUploadCount}/${d.pagiOtherCount}`,
      "Jam Upload Pagi": d.pagiJams.join(", ") || "-",
      "PIC Shift Siang": d.siangPic ?? "-",
      "Status Siang": statusMeta(d.siangStatus).label,
      "Upload Siang (Sesuai/Bantu)": `${d.siangUploadCount}/${d.siangOtherCount}`,
      "Jam Upload Siang": d.siangJams.join(", ") || "-",
      "Jam Tarikan Di DB": d.ticketJams.join(", ") || "-",
    }));
    const ws2 = XLSX.utils.json_to_sheet(sheet2Rows);
    XLSX.utils.book_append_sheet(wb, ws2, "Jadwal & Realisasi Harian");

    const sheet3Rows = activityLogs.map((l) => ({
      "Waktu Upload (WIB)": formatWibTimestamp(l.createdAt),
      Tanggal: l.tanggal,
      "Jam Tarikan": l.jam,
      Shift: l.shiftCode,
      "Nama Pengupload": l.uploadedBy,
      "Total Baris File": l.totalRows,
      "Baru Masuk": l.insertedCount,
      Update: l.updatedCount,
      Sama: l.unchangedCount,
      DS: l.dsCount,
      REG: l.regCount,
    }));
    const ws3 = XLSX.utils.json_to_sheet(
      sheet3Rows.length > 0
        ? sheet3Rows
        : [{ Info: "Belum ada aktivitas upload tercatat pada bulan ini." }]
    );
    XLSX.utils.book_append_sheet(wb, ws3, "Log Upload Detail");

    XLSX.writeFile(wb, `Jadwal-Upload-Monitoring-${payload.month}.xlsx`);
  }

  function handleExportCsv() {
    if (!payload) return;
    const esc = (v: unknown) => {
      const s = String(v ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const header = [
      "Nama PIC / Magang",
      "Region",
      "Kategori",
      "Status",
      "Jadwal Pagi",
      "Jadwal Siang",
      "Total Jadwal Berlalu",
      "Terlaksana",
      "Kurang Rutin (1x)",
      "Kelewat (0x)",
      "Upload Sesuai",
      "Upload Bantu",
      "Total Baris",
      "Kepatuhan %",
      "Penilaian",
    ];
    const rows = complianceRows.map((c) => [
      c.nama,
      c.regionLabel ?? "-",
      c.kategori,
      c.isActive ? "Aktif" : "Nonaktif",
      c.jadwalPagiBulan,
      c.jadwalSiangBulan,
      c.jadwalElapsed,
      c.terlaksanaCount,
      c.minimCount,
      c.kelewatCount,
      c.totalUploadSesuai,
      c.totalUploadBantu,
      c.totalRowsUploaded,
      c.compliancePct,
      c.ratingLabel,
    ]);
    const csv =
      "\uFEFF" +
      [header, ...rows].map((line) => line.map(esc).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Rekap-Kepatuhan-Upload-PIC-${payload.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      {!isFullMode && (
        <>
          {/* Compact Top Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-zinc-900 bg-white px-3 py-2.5 shadow-[3px_3px_0px_#18181B]">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                aria-label="Bulan Sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  if (e.target.value) setMonth(e.target.value);
                }}
                className="h-8 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-2.5 text-xs font-black text-zinc-900"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                aria-label="Bulan Berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void fetchSchedule({ silent: true })}
                disabled={refreshing}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </Button>

              {payload && (
                <div className="hidden items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-700 xl:flex">
                  <span className="text-zinc-500">Hari Ini:</span>
                  <span className="inline-flex items-center gap-1 text-[#1D4ED8]">
                    <Sun className="h-3.5 w-3.5" />
                    <strong className="text-zinc-900">
                      {payload.todaySummary.pagiPic || "—"}
                    </strong>
                  </span>
                  <span className="text-zinc-300">|</span>
                  <span className="inline-flex items-center gap-1 text-[#C2410C]">
                    <Sunset className="h-3.5 w-3.5" />
                    <strong className="text-zinc-900">
                      {payload.todaySummary.siangPic || "—"}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="yellow"
                onClick={() => void handleCopyAsImage()}
                disabled={!payload || copyingImage}
                title="Salin kalender jadwal resolusi HD (3360px) ke clipboard agar tajam saat ditempel di grup WhatsApp"
              >
                {copyingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : copiedImageDone ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <span>{copiedImageDone ? "Tersalin HD!" : "Salin Gambar HD"}</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleDownloadPng()}
                disabled={!payload || copyingImage}
                title="Unduh gambar kalender HD (PNG)"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">PNG</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="bg-[#107C41] text-white hover:bg-emerald-800"
                onClick={() => void handleExportExcel()}
                disabled={!payload}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Excel</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleExportCsv}
                disabled={!payload}
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">CSV</span>
              </Button>

              {isAdmin && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-purple-700 bg-purple-50 text-purple-900 hover:bg-purple-100"
                    onClick={() => {
                      const activeList = members.filter((m) => m.isActive);
                      if (!picSwapA && activeList[0]) setPicSwapA(activeList[0].nama);
                      if (!picSwapB && activeList[1]) setPicSwapB(activeList[1].nama);
                      const defDate = payload?.todayWib ?? getTodayDateWIB();
                      setPicSwapStart(defDate);
                      setPicSwapEnd(defDate);
                      setShowPicSwapModal(true);
                    }}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>Tukar / Ganti PIC</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setGenFromDate(payload?.startDate ?? `${month}-01`);
                      setShowGenerateBox((v) => !v);
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Generate Adil</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowRosterPanel((v) => !v)}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Roster ({members.length})</span>
                  </Button>
                </>
              )}
            </div>
          </div>

          {error && (
            <AlertBanner
              variant="error"
              title={error.title}
              description={error.reason}
              actionHint={error.action}
            />
          )}

          {notice && <AlertBanner variant="success" title={notice} />}

          {/* Panel Generate Jadwal Adil (Admin Collapsible) */}
          {isAdmin && showGenerateBox && (
            <form
              onSubmit={(e) => void handleGenerateFair(e)}
              className="flex flex-wrap items-end gap-3 rounded-2xl border-2 border-zinc-900 bg-[#EFF6FF] p-3.5 shadow-[3px_3px_0px_#18181B]"
            >
              <div className="space-y-1">
                <label className="block text-[11px] font-black uppercase text-zinc-700">
                  Mulai Tanggal
                </label>
                <input
                  type="date"
                  value={genFromDate}
                  min={payload?.startDate}
                  max={payload?.endDate}
                  onChange={(e) => setGenFromDate(e.target.value)}
                  className="h-9 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold"
                />
              </div>

              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold text-zinc-900">
                <input
                  type="checkbox"
                  checked={genOverwrite}
                  onChange={(e) => setGenOverwrite(e.target.checked)}
                />
                <span>Timpa jadwal terisi mulai tanggal di atas</span>
              </label>

              <Button type="submit" size="sm" disabled={busyKey === "generate"}>
                {busyKey === "generate" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Terapkan Jadwal Adil</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowGenerateBox(false)}
              >
                Tutup
              </Button>
            </form>
          )}

          {/* Panel Kelola Roster (Admin Collapsible) */}
          {isAdmin && showRosterPanel && (
            <div className="space-y-3 rounded-2xl border-2 border-zinc-900 bg-white p-3.5 shadow-[3px_3px_0px_#18181B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#00529B]" />
                  <h2 className="text-xs font-black uppercase tracking-wide text-zinc-900">
                    Kelola Peserta Piket &amp; Masuk/Keluar Tengah Bulan
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="yellow"
                    onClick={() => {
                      setNewActiveFrom(payload?.todayWib ?? getTodayDateWIB());
                      setShowAddMember((v) => !v);
                    }}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Tambah PIC / Magang</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => void handleSyncUsers()}
                    disabled={busyKey === "sync-users"}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-zinc-100 px-2.5 text-[11px] font-black text-zinc-800 hover:bg-[#FFF8D6]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Sinkron Akun PIC</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRosterPanel(false)}
                    className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
                    aria-label="Tutup panel roster"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {showAddMember && (
                <form
                  onSubmit={(e) => void handleAddMember(e)}
                  className="flex flex-wrap items-end gap-2.5 rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] p-3"
                >
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-black uppercase text-zinc-700">
                      Akun Terdaftar (Opsional)
                    </label>
                    <select
                      value={newUserId}
                      onChange={(e) => {
                        const uid = e.target.value;
                        setNewUserId(uid);
                        const found = payload?.registeredUsers.find(
                          (u) => u.id === uid
                        );
                        if (found) setNewNama(found.nama);
                      }}
                      className="h-8 min-w-[165px] rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
                    >
                      <option value="">— Ketik Manual —</option>
                      {(payload?.registeredUsers ?? []).map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nama} ({u.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-black uppercase text-zinc-700">
                      Nama PIC / Magang
                    </label>
                    <input
                      type="text"
                      required
                      value={newNama}
                      onChange={(e) => setNewNama(e.target.value)}
                      placeholder="Contoh: BUDI"
                      className="h-8 min-w-[155px] rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold uppercase"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-black uppercase text-zinc-700">
                      Kategori
                    </label>
                    <select
                      value={newKategori}
                      onChange={(e) =>
                        setNewKategori(e.target.value as "PIC" | "MAGANG")
                      }
                      className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
                    >
                      <option value="MAGANG">Anak Magang</option>
                      <option value="PIC">PIC Utama</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-black uppercase text-zinc-700">
                      Mulai Tanggal
                    </label>
                    <input
                      type="date"
                      value={newActiveFrom}
                      onChange={(e) => setNewActiveFrom(e.target.value)}
                      className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
                    />
                  </div>
                  <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={newAutoRebalance}
                      onChange={(e) => setNewAutoRebalance(e.target.checked)}
                    />
                    <span>Bagi ulang sisa bulan</span>
                  </label>
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    className="bg-[#107C41] text-white hover:bg-emerald-800"
                    disabled={busyKey === "add-member"}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Simpan</span>
                  </Button>
                </form>
              )}

              <div className="flex flex-wrap gap-1.5">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 text-xs ${
                      !m.isActive
                        ? "border-zinc-300 bg-zinc-100 opacity-75"
                        : "border-zinc-900 bg-[#FFFDF5]"
                    }`}
                  >
                    <span className="font-black text-zinc-900">{m.nama}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9.5px] font-black ${
                        m.kategori === "MAGANG"
                          ? "bg-[#FFD100] text-zinc-900"
                          : "bg-[#00529B] text-white"
                      }`}
                    >
                      {m.kategori}
                    </span>
                    {m.inactiveFrom && (
                      <span className="text-[10px] font-bold text-amber-800">
                        Keluar {m.inactiveFrom}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDeactivatingMember(m);
                        setDeactivateDate(
                          m.inactiveFrom ??
                            payload?.todayWib ??
                            getTodayDateWIB()
                        );
                      }}
                      title="Atur keluar tengah bulan"
                      className="rounded p-0.5 text-amber-700 hover:bg-amber-100"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMember(m)}
                      disabled={busyKey === `del:${m.id}`}
                      title="Hapus dari roster"
                      className="rounded p-0.5 text-[#E31E24] hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Keluar Tengah Bulan */}
      {deactivatingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleDeactivateMidMonth(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border-2 border-zinc-900 bg-white p-5 shadow-[6px_6px_0px_#18181B]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-zinc-900">
                Atur Keluar Tengah Bulan: {deactivatingMember.nama}
              </h3>
              <button
                type="button"
                onClick={() => setDeactivatingMember(null)}
                className="rounded-lg p-1 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-black text-zinc-700">
                Efektif Tidak Dijadwalkan Mulai Tanggal:
              </label>
              <input
                type="date"
                required
                value={deactivateDate}
                onChange={(e) => setDeactivateDate(e.target.value)}
                className="h-10 w-full rounded-xl border-2 border-zinc-900 px-3 text-sm font-bold"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-800">
              <input
                type="checkbox"
                checked={deactivateClearFuture}
                onChange={(e) => setDeactivateClearFuture(e.target.checked)}
              />
              <span>Hapus slot jadwal orang ini mulai tanggal efektif</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-800">
              <input
                type="checkbox"
                checked={deactivateRebalance}
                onChange={(e) => setDeactivateRebalance(e.target.checked)}
              />
              <span>Otomatis isi slot kosong secara adil dengan peserta lain</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeactivatingMember(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                disabled={busyKey === `deact:${deactivatingMember.id}`}
              >
                Simpan Perubahan
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Tukar / Ganti PIC Berhalangan (1 Hari atau Rentang Tanggal) */}
      {showPicSwapModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4"
          onClick={() => setShowPicSwapModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleBulkPicSwapOrReplace(e)}
            className="w-full max-w-lg space-y-4 rounded-2xl border-2 border-zinc-900 bg-white p-5 shadow-[6px_6px_0px_#18181B]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-black text-zinc-900">
                  <ArrowLeftRight className="h-4 w-4 text-purple-700" />
                  <span>Pertukaran / Penggantian Jadwal PIC</span>
                </h3>
                <p className="mt-0.5 text-xs font-medium text-zinc-500">
                  Gunakan jika ada PIC tidak berangkat (digantikan) atau dua PIC saling bertukar shift.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPicSwapModal(false)}
                aria-label="Tutup modal tukar PIC"
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Pilihan Mode */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPicSwapMode("REPLACE")}
                className={`rounded-xl border-2 px-3 py-2 text-left text-xs transition cursor-pointer ${
                  picSwapMode === "REPLACE"
                    ? "border-purple-700 bg-purple-50 text-purple-950"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <p className="font-black">Ganti PIC Tidak Berangkat</p>
                <p className="text-[11px] opacity-80">
                  Jadwal PIC A diganti oleh PIC B
                </p>
              </button>
              <button
                type="button"
                onClick={() => setPicSwapMode("SWAP")}
                className={`rounded-xl border-2 px-3 py-2 text-left text-xs transition cursor-pointer ${
                  picSwapMode === "SWAP"
                    ? "border-[#00529B] bg-blue-50 text-[#003B73]"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <p className="font-black">Tukar Jadwal 2 PIC</p>
                <p className="text-[11px] opacity-80">
                  Jadwal PIC A ↔ PIC B saling tukar
                </p>
              </button>
            </div>

            {/* Pilih PIC A & PIC B */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-black uppercase text-zinc-600">
                  {picSwapMode === "REPLACE"
                    ? "PIC Berhalangan / Tidak Berangkat"
                    : "PIC Pertama"}
                </label>
                <select
                  value={picSwapA}
                  onChange={(e) => setPicSwapA(e.target.value)}
                  className="h-9 w-full rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
                >
                  <option value="">— Pilih PIC —</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.nama}>
                      {m.nama} ({m.kategori})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-black uppercase text-zinc-600">
                  {picSwapMode === "REPLACE"
                    ? "Digantikan Oleh (PIC Pengganti)"
                    : "Bertukar Dengan (PIC Kedua)"}
                </label>
                <select
                  value={picSwapB}
                  onChange={(e) => setPicSwapB(e.target.value)}
                  className="h-9 w-full rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
                >
                  <option value="">— Pilih PIC —</option>
                  {members
                    .filter((m) => m.isActive)
                    .map((m) => (
                      <option key={m.id} value={m.nama}>
                        {m.nama} ({m.kategori})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Rentang Tanggal & Shift */}
            <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[11px] font-black uppercase text-zinc-600">
                  Rentang Tanggal
                </span>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const t = payload?.todayWib ?? getTodayDateWIB();
                      setPicSwapStart(t);
                      setPicSwapEnd(t);
                    }}
                    className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-[10px] font-bold hover:bg-zinc-100 cursor-pointer"
                  >
                    Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const t = payload?.todayWib ?? getTodayDateWIB();
                      setPicSwapStart(t);
                      setPicSwapEnd(payload?.endDate ?? t);
                    }}
                    className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-[10px] font-bold hover:bg-zinc-100 cursor-pointer"
                  >
                    Sisa Bulan Ini
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold text-zinc-500">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={picSwapStart}
                    onChange={(e) => setPicSwapStart(e.target.value)}
                    className="h-8 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold text-zinc-500">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={picSwapEnd}
                    onChange={(e) => setPicSwapEnd(e.target.value)}
                    className="h-8 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold text-zinc-500">
                    Shift
                  </label>
                  <select
                    value={picSwapShift}
                    onChange={(e) =>
                      setPicSwapShift(
                        e.target.value as "ALL" | "PAGI" | "SIANG"
                      )
                    }
                    className="h-8 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs font-bold"
                  >
                    <option value="ALL">Semua Shift (Pagi &amp; Siang)</option>
                    <option value="PAGI">Hanya Shift Pagi</option>
                    <option value="SIANG">Hanya Shift Siang</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPicSwapModal(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={busyKey === "swap-pic"}
              >
                {busyKey === "swap-pic" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                )}
                <span>Terapkan Perubahan</span>
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Detail Riwayat Update PIC untuk Tanggal yang Diklik */}
      {selectedDayRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4"
          onClick={() => setSelectedDetailDate(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[6px_6px_0px_#18181B]"
          >
            {/* Header Modal Tanggal */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-[#00529B] px-4 py-3 text-white">
              <div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#FFD100]" />
                  <h3 className="text-sm font-black sm:text-base">
                    Jadwal &amp; Riwayat Upload: {selectedDayRow.dayShort},{" "}
                    {formatTanggalIndo(selectedDayRow.tanggal)}
                  </h3>
                  {selectedDayRow.isToday && (
                    <span className="rounded bg-[#FFD100] px-1.5 py-0.5 text-[10px] font-black text-zinc-950">
                      HARI INI
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] font-semibold text-blue-100">
                  Detail tugas Shift Pagi &amp; Siang beserta riwayat update data
                  PIC hari ini
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={selectedDayIndex <= 0}
                  onClick={() => {
                    if (selectedDayIndex > 0) {
                      setSelectedDetailDate(
                        dailyRows[selectedDayIndex - 1].tanggal
                      );
                    }
                  }}
                  aria-label="Tanggal sebelumnya"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/30 bg-white/15 text-white hover:bg-white/25 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={
                    selectedDayIndex < 0 ||
                    selectedDayIndex >= dailyRows.length - 1
                  }
                  onClick={() => {
                    if (
                      selectedDayIndex >= 0 &&
                      selectedDayIndex < dailyRows.length - 1
                    ) {
                      setSelectedDetailDate(
                        dailyRows[selectedDayIndex + 1].tanggal
                      );
                    }
                  }}
                  aria-label="Tanggal berikutnya"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/30 bg-white/15 text-white hover:bg-white/25 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDetailDate(null)}
                  aria-label="Tutup modal tanggal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-zinc-900 hover:bg-[#FFD100]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* 2 Kartu Shift Hari Ini (Pagi & Siang) */}
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      shiftCode: "PAGI" as const,
                      title: "Shift Pagi (07:00 – 16:00 WIB)",
                      pic: selectedDayRow.pagiPic,
                      status: selectedDayRow.pagiStatus,
                      upCount: selectedDayRow.pagiUploadCount,
                      otherCount: selectedDayRow.pagiOtherCount,
                      jams: selectedDayRow.pagiJams,
                      uploaders: selectedDayRow.pagiUploaders,
                      rows: selectedDayRow.pagiRows,
                      cardBg: "bg-[#EFF6FF]",
                      badgeBg: "bg-[#1D4ED8] text-white",
                    },
                    {
                      shiftCode: "SIANG" as const,
                      title: "Shift Siang (17:00 – 21:00 WIB)",
                      pic: selectedDayRow.siangPic,
                      status: selectedDayRow.siangStatus,
                      upCount: selectedDayRow.siangUploadCount,
                      otherCount: selectedDayRow.siangOtherCount,
                      jams: selectedDayRow.siangJams,
                      uploaders: selectedDayRow.siangUploaders,
                      rows: selectedDayRow.siangRows,
                      cardBg: "bg-[#FFF7ED]",
                      badgeBg: "bg-[#C2410C] text-white",
                    },
                  ] as const
                ).map((s) => {
                  const sm = statusMeta(s.status);
                  const selectable = selectableMembersForDate(
                    selectedDayRow.tanggal
                  );
                  return (
                    <div
                      key={s.shiftCode}
                      className={`space-y-2 rounded-xl border-2 border-zinc-900 p-3 ${s.cardBg}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-black ${s.badgeBg}`}
                        >
                          {s.title}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${sm.className}`}
                        >
                          {sm.label}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold text-zinc-500">
                            PIC Bertugas
                          </p>
                          <p className="text-sm font-black text-zinc-900">
                            {s.pic || "Belum Dijadwalkan"}
                          </p>
                        </div>
                        {isAdmin && (
                          <select
                            value={s.pic ?? ""}
                            disabled={
                              busyKey ===
                              `${selectedDayRow.tanggal}:${s.shiftCode}`
                            }
                            onChange={(e) =>
                              void assignShift(
                                selectedDayRow.tanggal,
                                s.shiftCode,
                                e.target.value
                              )
                            }
                            aria-label={`Ubah PIC ${s.shiftCode}`}
                            className="h-8 max-w-[160px] rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
                          >
                            <option value="">— Kosongkan —</option>
                            {s.pic &&
                              !selectable.some(
                                (m) =>
                                  m.nama.toUpperCase() === s.pic?.toUpperCase()
                              ) && <option value={s.pic}>{s.pic}</option>}
                            {selectable.map((m) => (
                              <option key={m.id} value={m.nama}>
                                {m.nama} ({m.kategori})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-zinc-700">
                        <span>
                          Upload: {s.upCount}x sesuai
                          {s.otherCount > 0 ? ` + ${s.otherCount}x bantu` : ""}
                        </span>
                        {s.rows > 0 && (
                          <span>
                            • {s.rows.toLocaleString("id-ID")} baris
                          </span>
                        )}
                        {s.jams.length > 0 && (
                          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-900">
                            Jam: {s.jams.join(", ")}
                          </span>
                        )}
                        {s.uploaders.length > 0 && (
                          <span className="text-zinc-600">
                            oleh {s.uploaders.join(", ")}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Jam Data DB yang Masuk Hari Ini */}
              <div className="rounded-xl border border-zinc-200 bg-[#FFFDF5] p-3">
                <p className="text-[11px] font-black uppercase text-zinc-600">
                  Jam Tarikan Tercatat di Database (
                  {selectedDayRow.ticketJams.length} sesi)
                </p>
                {selectedDayRow.ticketJams.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedDayRow.ticketJams.map((jam) => (
                      <span
                        key={jam}
                        className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 font-mono text-xs font-black text-zinc-900"
                      >
                        {jam} WIB
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs font-semibold text-zinc-400">
                    Belum ada data pesanan masuk di database pada tanggal ini.
                  </p>
                )}
              </div>

              {/* Riwayat Update Data PIC Hari Ini */}
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-black uppercase text-zinc-900">
                  <History className="h-4 w-4 text-[#00529B]" />
                  <span>
                    Riwayat Update Data PIC ({selectedDayLogs.length} sesi)
                  </span>
                </h4>

                {selectedDayLogs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-5 text-center text-xs font-semibold text-zinc-500">
                    Belum ada riwayat upload dari PIC yang tercatat pada{" "}
                    {formatTanggalIndo(selectedDayRow.tanggal)}.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border-2 border-zinc-900">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-zinc-900 text-white">
                        <tr>
                          <th className="px-2.5 py-2 text-[10.5px] font-black uppercase">
                            Jam Upload
                          </th>
                          <th className="px-2.5 py-2 text-[10.5px] font-black uppercase">
                            Tarikan
                          </th>
                          <th className="px-2.5 py-2 text-[10.5px] font-black uppercase">
                            Shift
                          </th>
                          <th className="px-2.5 py-2 text-[10.5px] font-black uppercase">
                            PIC Pengupload
                          </th>
                          <th className="px-2.5 py-2 text-right text-[10.5px] font-black uppercase">
                            Total Baris
                          </th>
                          <th className="px-2.5 py-2 text-right text-[10.5px] font-black uppercase">
                            Baru / Upd / Sama
                          </th>
                          <th className="px-2.5 py-2 text-right text-[10.5px] font-black uppercase">
                            DS / REG
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 bg-white">
                        {selectedDayLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-blue-50/40">
                            <td className="px-2.5 py-2 font-mono text-[11px] font-bold text-zinc-700">
                              {formatWibClockOnly(log.createdAt)} WIB
                            </td>
                            <td className="px-2.5 py-2 font-mono font-black text-[#00529B]">
                              {log.jam} WIB
                            </td>
                            <td className="px-2.5 py-2">
                              <Badge
                                variant={
                                  log.shiftCode === "PAGI" ? "info" : "warning"
                                }
                              >
                                {log.shiftCode}
                              </Badge>
                            </td>
                            <td className="px-2.5 py-2 font-black text-zinc-900">
                              {log.uploadedBy}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold">
                              {log.totalRows.toLocaleString("id-ID")}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-[11px]">
                              +{log.insertedCount} / ~{log.updatedCount} / =
                              {log.unchangedCount}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-[11px]">
                              {log.dsCount} / {log.regCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Schedule Card */}
      <div
        ref={sheetContainerRef}
        style={
          isFullMode
            ? { height: fullHeight ?? "calc(100dvh - 96px)" }
            : undefined
        }
        className="flex flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B]"
      >
        {/* Clean Navigation Tabs Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-zinc-100 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "schedule",
                  label: `Kalender Jadwal (${formatMonthTitleIndo(month)})`,
                  icon: Calendar,
                },
                {
                  id: "compliance",
                  label: "Rekap Kepatuhan PIC",
                  icon: Award,
                },
                {
                  id: "logs",
                  label: `Riwayat Upload (${activityLogs.length})`,
                  icon: FileSpreadsheet,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubView(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-black transition ${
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

          <div className="flex flex-wrap items-center gap-1.5">
            {subView === "schedule" && (
              <div className="hidden items-center gap-2 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 md:flex">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#1D4ED8] text-[10px] font-black text-white">
                    P
                  </span>
                  <span>Pagi (07–16)</span>
                </span>
                <span className="text-zinc-300">•</span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#C2410C] text-[10px] font-black text-white">
                    S
                  </span>
                  <span>Siang (17–21)</span>
                </span>
              </div>
            )}

            {isFullMode && subView === "schedule" && (
              <button
                type="button"
                onClick={() => void handleCopyAsImage()}
                disabled={!payload || copyingImage}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2.5 text-[11px] font-black text-zinc-950"
              >
                <Copy className="h-3 w-3" />
                <span>Salin Gambar HD</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsFullMode((v) => !v)}
              className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 px-2.5 text-[11px] font-black transition ${
                isFullMode
                  ? "bg-[#FFD100] text-zinc-950"
                  : "bg-white text-zinc-900 hover:bg-zinc-200"
              }`}
            >
              {isFullMode ? (
                <>
                  <Minimize2 className="h-3 w-3" />
                  <span>Keluar Full</span>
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

        {loading && !payload ? (
          <div className="flex items-center justify-center gap-2 p-12">
            <Loader2 className="h-5 w-5 animate-spin text-[#00529B]" />
            <span className="text-xs font-bold text-zinc-600">
              Memuat kalender jadwal piket...
            </span>
          </div>
        ) : subView === "schedule" ? (
          <div className="flex flex-1 flex-col overflow-auto bg-[#F8FAFC]">
            {/* Instant "Lihat Jadwal Saya / Sorot PIC" Strip */}
            <div className="border-b border-zinc-200 bg-white px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-black uppercase tracking-wide text-zinc-500">
                  Sorot Jadwal:
                </span>

                <button
                  type="button"
                  onClick={() => setFilterPic("ALL")}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-black transition ${
                    filterPic === "ALL"
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  Semua PIC
                </button>

                {hasMyScheduleOption && (
                  <button
                    type="button"
                    onClick={() =>
                      setFilterPic((cur) =>
                        cur === currentUserUpper ? "ALL" : currentUserUpper
                      )
                    }
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full border-2 px-2.5 py-0.5 text-xs font-black transition ${
                      filterPic === currentUserUpper
                        ? "border-zinc-900 bg-[#FFD100] text-zinc-950 shadow-[2px_2px_0px_#18181B]"
                        : "border-amber-400 bg-amber-50 text-amber-950 hover:bg-[#FFD100]"
                    }`}
                  >
                    <Star className="h-3 w-3 fill-current" />
                    <span>Jadwal Saya ({currentUserUpper})</span>
                  </button>
                )}

                {picQuickStats
                  .filter((p) => p.nama !== currentUserUpper)
                  .map((p) => {
                    const active = filterPic === p.nama;
                    return (
                      <button
                        key={p.nama}
                        type="button"
                        onClick={() =>
                          setFilterPic((cur) =>
                            cur === p.nama ? "ALL" : p.nama
                          )
                        }
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                          active
                            ? "border-[#00529B] bg-[#00529B] text-white"
                            : "border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-400 hover:bg-white"
                        }`}
                      >
                        <span>{p.nama}</span>
                        <span
                          className={`rounded-full px-1.5 text-[10px] font-black ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-zinc-200 text-zinc-700"
                          }`}
                        >
                          {p.total}x
                        </span>
                      </button>
                    );
                  })}
              </div>

              {/* Ringkasan Jadwal 1 PIC (Sekali Lihat Langsung Tahu Tanggalnya!) */}
              {filterPic !== "ALL" && (
                <div className="mt-2.5 rounded-xl border-2 border-[#00529B] bg-[#EFF6FF] px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-black text-[#003B73]">
                        Jadwal {filterPic} — {formatMonthTitleIndo(month)}:
                      </span>
                      <span className="rounded-md bg-[#1D4ED8] px-2 py-0.5 text-[11px] font-black text-white">
                        {
                          focusedPicShifts.filter((s) => s.shift === "PAGI")
                            .length
                        }{" "}
                        Pagi
                      </span>
                      <span className="rounded-md bg-[#C2410C] px-2 py-0.5 text-[11px] font-black text-white">
                        {
                          focusedPicShifts.filter((s) => s.shift === "SIANG")
                            .length
                        }{" "}
                        Siang
                      </span>
                      <span className="font-bold text-zinc-600">
                        (Total {focusedPicShifts.length}x piket)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFilterPic("ALL")}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2 py-0.5 text-[11px] font-bold text-[#00529B] hover:bg-blue-50"
                    >
                      <X className="h-3 w-3" />
                      Tampilkan Semua
                    </button>
                  </div>

                  {focusedPicShifts.length === 0 ? (
                    <p className="mt-1 text-xs font-semibold text-zinc-500">
                      Tidak ada jadwal piket upload untuk {filterPic} pada bulan
                      ini.
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {focusedPicShifts.map((item) => (
                        <button
                          key={`${item.tanggal}-${item.shift}`}
                          type="button"
                          onClick={() => setSelectedDetailDate(item.tanggal)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:scale-[1.02] ${
                            item.shift === "PAGI"
                              ? "border-blue-300 bg-white text-[#1E3A8A] hover:bg-blue-50"
                              : "border-orange-300 bg-white text-[#9A3412] hover:bg-orange-50"
                          }`}
                        >
                          <span
                            className={`inline-flex h-4 w-4 items-center justify-center rounded text-[10px] font-black text-white ${
                              item.shift === "PAGI"
                                ? "bg-[#1D4ED8]"
                                : "bg-[#C2410C]"
                            }`}
                          >
                            {item.shift === "PAGI" ? "P" : "S"}
                          </span>
                          <span>
                            {item.dayShort}, {item.dayNum}
                          </span>
                          {item.isToday && (
                            <span className="rounded bg-[#FFD100] px-1 text-[9px] font-black text-zinc-950">
                              HARI INI
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bar Admin: Drag & Drop PIC Langsung ke Hari/Shift, Mode Kuas 1-Klik, & Tukar 2 Slot */}
            {isAdmin && (
              <div className="border-b border-zinc-200 bg-emerald-50/60 px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wide text-emerald-900">
                      <Paintbrush className="h-3.5 w-3.5" />
                      <span>Atur Cepat (Seret PIC ke Shift atau Klik untuk Kuas):</span>
                    </span>

                    {members
                      .filter((m) => m.isActive)
                      .map((m) => {
                        const isBrush = quickBrushPic === m.nama;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              setDraggingMember({
                                nama: m.nama,
                                kategori: m.kategori,
                              });
                              setDraggingSlot(null);
                              e.dataTransfer.effectAllowed = "copyMove";
                            }}
                            onDragEnd={() => {
                              setDraggingMember(null);
                              setDragOverTarget(null);
                            }}
                            onClick={() => {
                              setSwapSlotMode(false);
                              setSwapFirstSlot(null);
                              setInlineEditingSlot(null);
                              setQuickBrushPic((cur) =>
                                cur === m.nama ? null : m.nama
                              );
                            }}
                            title={`Seret ${m.nama} langsung ke Pagi/Siang, atau klik untuk isi cepat 1-klik`}
                            className={`inline-flex cursor-grab items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-black transition active:cursor-grabbing ${
                              isBrush
                                ? "border-zinc-900 bg-[#075E54] text-white shadow-[2px_2px_0px_#18181B]"
                                : "border-emerald-300 bg-white text-zinc-900 hover:border-zinc-900 hover:bg-[#FFFDF5]"
                            }`}
                          >
                            <GripVertical className="h-3 w-3 opacity-45" />
                            <span>{m.nama}</span>
                          </button>
                        );
                      })}

                    <button
                      type="button"
                      onClick={() => {
                        setSwapSlotMode(false);
                        setSwapFirstSlot(null);
                        setInlineEditingSlot(null);
                        setQuickBrushPic((cur) => (cur === "" ? null : ""));
                      }}
                      title="Klik slot Pagi/Siang untuk mengosongkan jadwal"
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                        quickBrushPic === ""
                          ? "border-red-700 bg-red-600 text-white"
                          : "border-zinc-300 bg-white text-zinc-600 hover:bg-red-50 hover:text-red-700"
                      }`}
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Kosongkan</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(quickBrushPic !== null || swapSlotMode) && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickBrushPic(null);
                          setSwapSlotMode(false);
                          setSwapFirstSlot(null);
                        }}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100"
                      >
                        <X className="h-3 w-3" />
                        <span>Selesai</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setQuickBrushPic(null);
                        setInlineEditingSlot(null);
                        setSwapFirstSlot(null);
                        setSwapSlotMode((v) => !v);
                      }}
                      className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-black transition ${
                        swapSlotMode
                          ? "border-purple-900 bg-purple-700 text-white shadow-[2px_2px_0px_#18181B]"
                          : "border-purple-300 bg-white text-purple-900 hover:bg-purple-50"
                      }`}
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      <span>
                        {swapSlotMode
                          ? swapFirstSlot
                            ? `Pilih Tujuan Tukar (${swapFirstSlot.picNama})`
                            : "Mode Tukar: Klik Slot 1"
                          : "Tukar 2 Slot"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Monthly 7-Column Calendar Grid (Senin - Minggu) */}
            <div className="p-3">
              {/* Weekday Header Row */}
              <div className="grid grid-cols-7 gap-2 pb-2">
                {WEEKDAY_LABELS.map((wd) => (
                  <div
                    key={wd.short}
                    className={`rounded-xl py-1.5 text-center text-[11px] font-black uppercase tracking-wider text-white ${
                      wd.weekend ? "bg-[#B91C1C]" : "bg-zinc-900"
                    }`}
                  >
                    <span className="hidden sm:inline">{wd.short}</span>
                    <span className="sm:hidden">{wd.short.slice(0, 3)}</span>
                  </div>
                ))}
              </div>

              {/* Calendar Weeks */}
              {calendarWeeks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-xs font-bold text-zinc-500">
                  Belum ada data tanggal pada bulan ini.
                </div>
              ) : (
                <div className="space-y-2">
                  {calendarWeeks.map((week, wIdx) => (
                    <div key={`week-${wIdx}`} className="grid grid-cols-7 gap-2">
                      {week.map((day, dIdx) => {
                        if (!day) {
                          return (
                            <div
                              key={`empty-${wIdx}-${dIdx}`}
                              className="min-h-[92px] rounded-xl border border-dashed border-zinc-200/90 bg-zinc-100/50"
                            />
                          );
                        }

                        const logCount = (logsByDate.get(day.tanggal) ?? [])
                          .length;
                        const pagiName = day.pagiPic?.trim().toUpperCase() || "";
                        const siangName =
                          day.siangPic?.trim().toUpperCase() || "";

                        const isPagiFocus =
                          filterPic !== "ALL" && pagiName === filterPic;
                        const isSiangFocus =
                          filterPic !== "ALL" && siangName === filterPic;
                        const isDayFocused = isPagiFocus || isSiangFocus;
                        const isDimmed = filterPic !== "ALL" && !isDayFocused;

                        const isPagiMine =
                          filterPic === "ALL" &&
                          Boolean(currentUserUpper) &&
                          pagiName === currentUserUpper;
                        const isSiangMine =
                          filterPic === "ALL" &&
                          Boolean(currentUserUpper) &&
                          siangName === currentUserUpper;

                        const hasMissed =
                          day.pagiStatus === "KELEWAT" ||
                          day.siangStatus === "KELEWAT";

                        const pagiDot = shiftStatusDot(day.pagiStatus);
                        const siangDot = shiftStatusDot(day.siangStatus);

                        return (
                          <div
                            key={day.tanggal}
                            onClick={() => setSelectedDetailDate(day.tanggal)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedDetailDate(day.tanggal);
                              }
                            }}
                            title={`Klik untuk lihat detail & riwayat upload ${day.dayShort}, ${day.tanggal}`}
                            className={`group flex min-h-[96px] cursor-pointer flex-col justify-between rounded-xl border p-2 text-left transition-all ${
                              isDimmed ? "opacity-30 hover:opacity-80" : ""
                            } ${
                              isDayFocused
                                ? "border-2 border-[#00529B] bg-[#FEFCE8] shadow-[2px_2px_0px_#00529B]"
                                : day.isToday
                                  ? "border-2 border-zinc-900 bg-[#FFFBEB] shadow-[2px_2px_0px_#18181B]"
                                  : day.isWeekend
                                    ? "border-rose-200 bg-rose-50/40 hover:border-rose-400 hover:bg-white"
                                    : "border-zinc-200 bg-white hover:border-zinc-900 hover:shadow-xs"
                            }`}
                          >
                            {/* Top Row: Date + Today/Log Indicator */}
                            <div className="mb-1.5 flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1">
                                <span
                                  className={`text-sm font-black leading-none ${
                                    day.isWeekend
                                      ? "text-[#DC2626]"
                                      : "text-zinc-900"
                                  }`}
                                >
                                  {day.dayNum}
                                </span>
                                {day.isToday && (
                                  <span className="rounded bg-[#FFD100] px-1 py-0.5 text-[8.5px] font-black leading-none text-zinc-950">
                                    HARI INI
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                {logCount > 0 && (
                                  <span className="rounded bg-emerald-100 px-1 py-0.5 font-mono text-[9.5px] font-black leading-none text-emerald-800">
                                    {logCount}x
                                  </span>
                                )}
                                {hasMissed && (
                                  <span
                                    className="h-2 w-2 rounded-full bg-[#E31E24]"
                                    title="Ada shift kelewat upload"
                                  />
                                )}
                              </div>
                            </div>

                            {/* 2 Clean Shift Rows: Pagi & Siang */}
                            <div className="space-y-1">
                              {(
                                [
                                  {
                                    shiftCode: "PAGI" as const,
                                    letter: "P",
                                    name: pagiName,
                                    isFocused: isPagiFocus,
                                    isMine: isPagiMine,
                                    dot: pagiDot,
                                    normalBg:
                                      "bg-[#DBEAFE] text-[#0F172A] border-blue-200",
                                    focusBg:
                                      "bg-[#1D4ED8] text-white border-[#1E3A8A]",
                                    badgeBg: "bg-[#1D4ED8] text-white",
                                    badgeFocusBg: "bg-white text-[#1D4ED8]",
                                  },
                                  {
                                    shiftCode: "SIANG" as const,
                                    letter: "S",
                                    name: siangName,
                                    isFocused: isSiangFocus,
                                    isMine: isSiangMine,
                                    dot: siangDot,
                                    normalBg:
                                      "bg-[#FFEDD5] text-[#0F172A] border-orange-200",
                                    focusBg:
                                      "bg-[#C2410C] text-white border-[#9A3412]",
                                    badgeBg: "bg-[#C2410C] text-white",
                                    badgeFocusBg: "bg-white text-[#C2410C]",
                                  },
                                ] as const
                              ).map((slot) => {
                                const dropKey = `${day.tanggal}:${slot.shiftCode}`;
                                const isDropHover =
                                  isAdmin &&
                                  Boolean(draggingSlot || draggingMember) &&
                                  dragOverTarget === dropKey;
                                const isInlineEditing =
                                  isAdmin &&
                                  inlineEditingSlot?.tanggal === day.tanggal &&
                                  inlineEditingSlot?.shiftCode === slot.shiftCode;
                                const isSwapFirst =
                                  swapSlotMode &&
                                  swapFirstSlot?.tanggal === day.tanggal &&
                                  swapFirstSlot?.shiftCode === slot.shiftCode;
                                const isBusySlot =
                                  busyKey === `${day.tanggal}:${slot.shiftCode}` ||
                                  busyKey === `swap:${day.tanggal}:${slot.shiftCode}`;
                                const selectableForSlot = isInlineEditing
                                  ? selectableMembersForDate(day.tanggal)
                                  : [];

                                if (isInlineEditing) {
                                  return (
                                    <div
                                      key={slot.shiftCode}
                                      onClick={(e) => e.stopPropagation()}
                                      className="rounded-lg border-2 border-[#00529B] bg-white p-0.5 shadow-sm"
                                    >
                                      <select
                                        autoFocus
                                        value={slot.name}
                                        disabled={isBusySlot}
                                        onBlur={() => setInlineEditingSlot(null)}
                                        onKeyDown={(e) => {
                                          if (e.key === "Escape") {
                                            setInlineEditingSlot(null);
                                          }
                                        }}
                                        onChange={(e) => {
                                          const nextPic = e.target.value;
                                          setInlineEditingSlot(null);
                                          void assignShift(
                                            day.tanggal,
                                            slot.shiftCode,
                                            nextPic
                                          );
                                        }}
                                        aria-label={`Pilih PIC ${day.tanggal} ${slot.shiftCode}`}
                                        className="h-6 w-full rounded bg-white px-1 text-[11px] font-black text-zinc-900 focus:outline-none"
                                      >
                                        <option value="">— Kosongkan —</option>
                                        {slot.name &&
                                          !selectableForSlot.some(
                                            (m) =>
                                              m.nama.toUpperCase() ===
                                              slot.name.toUpperCase()
                                          ) && (
                                            <option value={slot.name}>
                                              {slot.name}
                                            </option>
                                          )}
                                        {selectableForSlot.map((m) => (
                                          <option key={m.id} value={m.nama}>
                                            {m.nama} ({m.kategori})
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    key={slot.shiftCode}
                                    draggable={isAdmin && Boolean(slot.name)}
                                    onClick={(e) => {
                                      if (!isAdmin) return;
                                      e.stopPropagation();
                                      if (swapSlotMode) {
                                        if (!swapFirstSlot) {
                                          setSwapFirstSlot({
                                            tanggal: day.tanggal,
                                            shiftCode: slot.shiftCode,
                                            picNama: slot.name || "Kosong",
                                          });
                                        } else {
                                          const first = swapFirstSlot;
                                          setSwapFirstSlot(null);
                                          setSwapSlotMode(false);
                                          void swapShifts(
                                            first,
                                            day.tanggal,
                                            slot.shiftCode
                                          );
                                        }
                                        return;
                                      }
                                      if (quickBrushPic !== null) {
                                        void assignShift(
                                          day.tanggal,
                                          slot.shiftCode,
                                          quickBrushPic
                                        );
                                        return;
                                      }
                                      setInlineEditingSlot({
                                        tanggal: day.tanggal,
                                        shiftCode: slot.shiftCode,
                                      });
                                    }}
                                    onDragStart={(e) => {
                                      if (!isAdmin || !slot.name) return;
                                      e.stopPropagation();
                                      setDraggingMember(null);
                                      setDraggingSlot({
                                        tanggal: day.tanggal,
                                        shiftCode: slot.shiftCode,
                                        picNama: slot.name,
                                      });
                                      e.dataTransfer.effectAllowed = "move";
                                    }}
                                    onDragEnd={() => {
                                      setDraggingSlot(null);
                                      setDragOverTarget(null);
                                    }}
                                    onDragOver={(e) => {
                                      if (
                                        !isAdmin ||
                                        (!draggingSlot && !draggingMember)
                                      )
                                        return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (dragOverTarget !== dropKey) {
                                        setDragOverTarget(dropKey);
                                      }
                                    }}
                                    onDragLeave={() => {
                                      if (dragOverTarget === dropKey) {
                                        setDragOverTarget(null);
                                      }
                                    }}
                                    onDrop={(e) => {
                                      if (!isAdmin) return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setDragOverTarget(null);
                                      if (draggingMember) {
                                        const picToAssign = draggingMember.nama;
                                        setDraggingMember(null);
                                        void assignShift(
                                          day.tanggal,
                                          slot.shiftCode,
                                          picToAssign
                                        );
                                        return;
                                      }
                                      if (draggingSlot) {
                                        void swapShifts(
                                          draggingSlot,
                                          day.tanggal,
                                          slot.shiftCode
                                        );
                                      }
                                    }}
                                    title={
                                      isAdmin
                                        ? "Klik langsung untuk ganti PIC (tanpa popup) • Atau seret ke slot lain"
                                        : undefined
                                    }
                                    className={`flex items-center justify-between gap-1 rounded-lg border px-1.5 py-1 text-[11px] font-extrabold transition ${
                                      slot.isFocused
                                        ? slot.focusBg
                                        : slot.name
                                          ? slot.normalBg
                                          : "border-dashed border-zinc-200 bg-zinc-50 text-zinc-400"
                                    } ${
                                      slot.isMine
                                        ? "ring-2 ring-zinc-900"
                                        : ""
                                    } ${
                                      isSwapFirst
                                        ? "ring-2 ring-purple-700 bg-purple-100 text-purple-950"
                                        : ""
                                    } ${
                                      isDropHover
                                        ? "ring-2 ring-[#00529B] scale-[1.03]"
                                        : ""
                                    } ${
                                      isAdmin
                                        ? "cursor-pointer hover:ring-1 hover:ring-[#00529B]"
                                        : ""
                                    }`}
                                  >
                                    <div className="flex min-w-0 items-center gap-1">
                                      <span
                                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9.5px] font-black ${
                                          slot.isFocused
                                            ? slot.badgeFocusBg
                                            : slot.name
                                              ? slot.badgeBg
                                              : "bg-zinc-300 text-white"
                                        }`}
                                      >
                                        {slot.letter}
                                      </span>
                                      <span className="truncate leading-tight">
                                        {isBusySlot
                                          ? "..."
                                          : slot.name || "—"}
                                      </span>
                                    </div>
                                    {slot.dot && (
                                      <span
                                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${slot.dot}`}
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {/* Subtle Bottom Hint */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-[11px] font-semibold text-zinc-600">
                <span>
                  <strong>Klik kotak tanggal mana saja</strong> untuk melihat{" "}
                  <strong>Riwayat Update Data PIC</strong> hari itu
                  {isAdmin
                    ? " atau mengubah PIC Pagi/Siang (bisa juga seret/drag nama PIC antar kotak untuk tukar jadwal)."
                    : "."}
                </span>
                <span className="text-[10.5px] font-bold text-[#00529B]">
                  Titik hijau = sudah upload • Titik merah = kelewat
                </span>
              </div>
            </div>
          </div>
        ) : subView === "compliance" ? (
          <div className="flex-1 overflow-auto">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-zinc-900 text-white">
                <tr>
                  <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                    PIC / Anak Magang
                  </th>
                  <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                    Region
                  </th>
                  <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                    Periode Aktif
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    Pagi
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    Siang
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    Berlalu
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase text-emerald-300">
                    Terlaksana
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase text-amber-300">
                    Minim (1x)
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase text-red-300">
                    Kelewat (0x)
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    Upload (Sesuai / Bantu)
                  </th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-black uppercase">
                    Total Baris
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    % Patuh
                  </th>
                  <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                    Penilaian
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {complianceRows.map((c) => {
                  const rm = ratingMeta(c.rating);
                  return (
                    <tr
                      key={c.nama}
                      className={
                        !c.isActive
                          ? "bg-zinc-50 text-zinc-500"
                          : "bg-white hover:bg-blue-50/30"
                      }
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-zinc-900">
                            {c.nama}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-black ${
                              c.kategori === "MAGANG"
                                ? "bg-[#FFD100] text-zinc-900"
                                : "bg-[#00529B] text-white"
                            }`}
                          >
                            {c.kategori}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-zinc-700">
                        {c.regionLabel ?? "-"}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        {c.activeFrom ?? "-"}
                        {c.inactiveFrom
                          ? ` → keluar ${c.inactiveFrom}`
                          : " (Aktif)"}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold">
                        {c.jadwalPagiBulan}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold">
                        {c.jadwalSiangBulan}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-black">
                        {c.jadwalElapsed}/{c.jadwalTotalBulan}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-black text-emerald-700">
                        {c.terlaksanaCount} ({c.lengkapCount} lengkap)
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-black text-amber-700">
                        {c.minimCount}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-black text-[#E31E24]">
                        {c.kelewatCount}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold">
                        {c.totalUploadSesuai} / {c.totalUploadBantu} bantu
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold">
                        {c.totalRowsUploaded.toLocaleString("id-ID")}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm font-black">
                        {c.compliancePct}%
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded-lg border px-2 py-0.5 text-[10.5px] font-black ${rm.className}`}
                        >
                          {rm.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex-1 overflow-auto">
            {activityLogs.length === 0 ? (
              <div className="p-10 text-center text-xs font-bold text-zinc-500">
                Belum ada riwayat upload data tercatat pada bulan {month}.
              </div>
            ) : (
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-zinc-900 text-white">
                  <tr>
                    <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                      Waktu Upload (WIB)
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                      Tanggal Data
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                      Jam Tarikan
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                      Shift
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-black uppercase">
                      Pengupload
                    </th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-black uppercase">
                      Total Baris
                    </th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-black uppercase">
                      Baru / Update / Sama
                    </th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-black uppercase">
                      DS / REG
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {activityLogs.map((l: UploadActivityLogItem) => (
                    <tr
                      key={l.id}
                      onClick={() => setSelectedDetailDate(l.tanggal)}
                      className="cursor-pointer bg-white hover:bg-blue-50/30"
                    >
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold text-zinc-700">
                        {formatWibTimestamp(l.createdAt)}
                      </td>
                      <td className="px-3 py-2 font-mono font-bold">
                        {l.tanggal}
                      </td>
                      <td className="px-3 py-2 font-mono font-black text-[#00529B]">
                        {l.jam} WIB
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={l.shiftCode === "PAGI" ? "info" : "warning"}
                        >
                          {l.shiftCode}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 font-black text-zinc-900">
                        {l.uploadedBy}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold">
                        {l.totalRows.toLocaleString("id-ID")}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[11px]">
                        +{l.insertedCount} / ~{l.updatedCount} / =
                        {l.unchangedCount}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[11px]">
                        {l.dsCount} DS • {l.regCount} REG
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
