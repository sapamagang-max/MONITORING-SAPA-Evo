"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Sparkles,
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
  copyScheduleMatrixAsImage,
  downloadScheduleMatrixAsImage,
  getScheduleCellCode,
  type ScheduleMatrixMemberRow,
} from "@/lib/schedule-image-export";
import { formatTanggalIndo, getTodayDateWIB } from "@/lib/utils";
import type {
  PicComplianceRow,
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

interface ActiveCellPopover {
  memberNama: string;
  tanggal: string;
  code: "P7" | "S13" | "L" | "-";
}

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

function shortDayIndo2(dayShort: string): string {
  switch (dayShort.trim().toUpperCase()) {
    case "SEN":
      return "SN";
    case "SEL":
      return "SL";
    case "RAB":
      return "RB";
    case "KAM":
      return "KM";
    case "JUM":
      return "JM";
    case "SAB":
      return "SB";
    case "MIN":
      return "MG";
    default:
      return dayShort.slice(0, 2).toUpperCase();
  }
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

export function UploadScheduleWorkspace({
  userRole,
  currentUserName,
}: UploadScheduleWorkspaceProps) {
  const isAdmin = userRole === "super_admin";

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

  // Modal Detail Riwayat Update PIC per Tanggal (klik tanggal)
  const [selectedDetailDate, setSelectedDetailDate] = useState<string | null>(
    null
  );

  // Popover cepat edit sel Spreadsheet (khusus Admin)
  const [cellPopover, setCellPopover] = useState<ActiveCellPopover | null>(
    null
  );

  // Salin / Unduh Gambar Jadwal
  const [copyingImage, setCopyingImage] = useState(false);
  const [copiedImageDone, setCopiedImageDone] = useState(false);

  // Toggle Panel Kelola Roster (ringkas, tertutup secara default agar tak makan tempat)
  const [showRosterPanel, setShowRosterPanel] = useState(false);

  // Drag & Drop tukar jadwal
  const [draggingSlot, setDraggingSlot] = useState<DragPayload | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Form Tambah PIC / Anak Magang tengah bulan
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

  // Panel Generate Jadwal Adil
  const [showGenerateBox, setShowGenerateBox] = useState(false);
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
      setFullHeight(Math.max(380, Math.floor(window.innerHeight - top - 16)));
    }
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (cellPopover) setCellPopover(null);
        else if (selectedDetailDate) setSelectedDetailDate(null);
        else setIsFullMode(false);
      }
    }
    window.addEventListener("keydown", onEsc);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", onEsc);
    };
  }, [isFullMode, cellPopover, selectedDetailDate]);

  useEffect(() => {
    if (!cellPopover) return;
    function closeOutside(e: MouseEvent) {
      const el = e.target as HTMLElement | null;
      if (!el?.closest("[data-schedule-popover]")) {
        setCellPopover(null);
      }
    }
    document.addEventListener("mousedown", closeOutside);
    return () => document.removeEventListener("mousedown", closeOutside);
  }, [cellPopover]);

  const members = useMemo(() => payload?.members ?? [], [payload]);
  const dailyRows = useMemo(() => payload?.dailyRows ?? [], [payload]);
  const complianceRows = useMemo(
    () => payload?.complianceByPic ?? [],
    [payload]
  );
  const activityLogs = useMemo(() => payload?.activityLogs ?? [], [payload]);

  const complianceByName = useMemo(() => {
    const map = new Map<string, PicComplianceRow>();
    for (const c of complianceRows) {
      map.set(c.nama.toUpperCase(), c);
    }
    return map;
  }, [complianceRows]);

  const matrixMembers = useMemo<ScheduleMatrixMemberRow[]>(() => {
    const seen = new Set<string>();
    const list: ScheduleMatrixMemberRow[] = [];

    for (const m of members) {
      const key = m.nama.trim().toUpperCase();
      seen.add(key);
      const comp = complianceByName.get(key);
      list.push({
        nama: key,
        kategori: m.kategori,
        regionLabel:
          comp?.regionLabel || (m.kategori === "MAGANG" ? "MAGANG" : "HO"),
        isActive: m.isActive,
        activeFrom: m.activeFrom,
        inactiveFrom: m.inactiveFrom,
      });
    }

    for (const c of complianceRows) {
      const key = c.nama.trim().toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        nama: key,
        kategori: c.kategori,
        regionLabel:
          c.regionLabel || (c.kategori === "MAGANG" ? "MAGANG" : "HO"),
        isActive: c.isActive,
        activeFrom: c.activeFrom,
        inactiveFrom: c.inactiveFrom,
      });
    }

    list.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const rCmp = a.regionLabel.localeCompare(b.regionLabel);
      if (rCmp !== 0) return rCmp;
      return a.nama.localeCompare(b.nama);
    });
    return list;
  }, [members, complianceRows, complianceByName]);

  const displayedMatrixMembers = useMemo(() => {
    if (filterPic === "ALL") return matrixMembers;
    return matrixMembers.filter((m) => m.nama.toUpperCase() === filterPic);
  }, [matrixMembers, filterPic]);

  const logsByDate = useMemo(() => {
    const map = new Map<string, UploadActivityLogItem[]>();
    for (const log of activityLogs) {
      const arr = map.get(log.tanggal) ?? [];
      arr.push(log);
      map.set(log.tanggal, arr);
    }
    return map;
  }, [activityLogs]);

  const dailySummaryStats = useMemo(() => {
    const pagiCounts: number[] = [];
    const siangCounts: number[] = [];
    const masukCounts: number[] = [];
    const liburCounts: number[] = [];
    const uploadCounts: number[] = [];

    for (const day of dailyRows) {
      let p = 0;
      let s = 0;
      let l = 0;
      for (const m of displayedMatrixMembers) {
        const code = getScheduleCellCode(m, day);
        if (code === "P7") p += 1;
        else if (code === "S13") s += 1;
        else if (code === "L") l += 1;
      }
      pagiCounts.push(p);
      siangCounts.push(s);
      masukCounts.push(p + s);
      liburCounts.push(l);
      uploadCounts.push((logsByDate.get(day.tanggal) ?? []).length);
    }

    return {
      pagiCounts,
      siangCounts,
      masukCounts,
      liburCounts,
      uploadCounts,
    };
  }, [dailyRows, displayedMatrixMembers, logsByDate]);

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
    setCellPopover(null);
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
          ? `Jadwal ${tanggal} (${shiftCode === "PAGI" ? "P7 Pagi" : "S13 Siang"}) diatur ke ${picNama}.`
          : `Slot ${tanggal} (${shiftCode}) dikosongkan (Libur).`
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
            title: "Gagal Memindahkan Jadwal",
            reason: "Gagal menukar posisi jadwal PIC.",
            action: "Coba seret ulang atau klik sel langsung.",
          }
        );
        return;
      }
      setNotice(
        `Jadwal ${from.picNama} (${from.tanggal} ${from.shiftCode}) dipindah/ditukar ke ${toTanggal} (${toShift}).`
      );
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
      setDraggingSlot(null);
      setDragOverTarget(null);
    }
  }

  async function handleCopyAsImage() {
    if (!payload) return;
    setCopyingImage(true);
    setError(null);
    try {
      const res = await copyScheduleMatrixAsImage({
        month,
        dailyRows,
        members: displayedMatrixMembers,
      });
      if (res === "copied") {
        setCopiedImageDone(true);
        setNotice(
          "Gambar jadwal tersalin ke clipboard! Tekan Ctrl+V di grup WhatsApp untuk membagikan."
        );
        window.setTimeout(() => setCopiedImageDone(false), 2500);
      } else {
        setNotice(
          "Browser membatasi salin gambar otomatis — file PNG jadwal langsung diunduh agar siap dikirim ke grup."
        );
      }
    } catch {
      setError({
        title: "Gagal Membuat Gambar Jadwal",
        reason: "Terjadi kendala saat merender PNG jadwal piket.",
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
      await downloadScheduleMatrixAsImage({
        month,
        dailyRows,
        members: displayedMatrixMembers,
      });
      setNotice(`Gambar PNG jadwal ${formatMonthTitleIndo(month)} diunduh.`);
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
          deactivateRebalance ? ", slot kosong otomatis dibagi adil ke peserta lain" : ""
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
      "Jadwal Pagi (P7)": c.jadwalPagiBulan,
      "Jadwal Siang (S13)": c.jadwalSiangBulan,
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
      "PIC Shift Pagi (P7)": d.pagiPic ?? "-",
      "Status Pagi": statusMeta(d.pagiStatus).label,
      "Upload Pagi (Sesuai/Bantu)": `${d.pagiUploadCount}/${d.pagiOtherCount}`,
      "Jam Upload Pagi": d.pagiJams.join(", ") || "-",
      "PIC Shift Siang (S13)": d.siangPic ?? "-",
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

    XLSX.writeFile(wb, `Audit-Jadwal-Upload-SAPA-${payload.month}.xlsx`);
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
      "Jadwal Pagi (P7)",
      "Jadwal Siang (S13)",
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
          {/* Compact Single-Row Toolbar */}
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
                <div className="hidden items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-700 2xl:flex">
                  <span className="inline-flex items-center gap-1 text-[#1E3A8A]">
                    <span className="inline-block rounded bg-[#DBEAFE] px-1.5 py-0.5 font-black">
                      P7
                    </span>
                    {payload.todaySummary.pagiPic || "—"} (
                    {payload.todaySummary.pagiUploadCount}x)
                  </span>
                  <span className="text-zinc-300">|</span>
                  <span className="inline-flex items-center gap-1 text-[#9A3412]">
                    <span className="inline-block rounded bg-[#FFEDD5] px-1.5 py-0.5 font-black">
                      S13
                    </span>
                    {payload.todaySummary.siangPic || "—"} (
                    {payload.todaySummary.siangUploadCount}x)
                  </span>
                  <span className="text-zinc-300">|</span>
                  <span className="text-emerald-700">
                    Patuh {payload.summary.totalPatuhShifts}/
                    {payload.summary.totalElapsedShifts}
                  </span>
                  {payload.summary.totalMissedShifts > 0 && (
                    <span className="rounded bg-[#FFE4E6] px-1.5 py-0.5 font-black text-[#9F1239]">
                      {payload.summary.totalMissedShifts} kelewat
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Tombol Salin Gambar (Share WA Grup) + Download PNG */}
              <Button
                type="button"
                size="sm"
                variant="yellow"
                onClick={() => void handleCopyAsImage()}
                disabled={!payload || copyingImage}
                title="Salin matriks jadwal jadi gambar PNG agar bisa langsung ditempel (Ctrl+V) ke WhatsApp grup"
              >
                {copyingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : copiedImageDone ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <span>{copiedImageDone ? "Tersalin!" : "Salin Gambar"}</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleDownloadPng()}
                disabled={!payload || copyingImage}
                title="Unduh gambar jadwal PNG"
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

          {/* Ringkasan Cepat Hari Ini (khusus layar < 2xl agar tetap ringkas 1 baris) */}
          {payload && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-3 py-1.5 text-[11px] font-bold text-zinc-700 2xl:hidden">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1 text-[#1E3A8A]">
                  <span className="rounded bg-[#DBEAFE] px-1.5 py-0.5 font-black">
                    P7 Pagi (07–16)
                  </span>
                  <strong className="text-zinc-900">
                    {payload.todaySummary.pagiPic || "Belum Diatur"}
                  </strong>
                  <span>({payload.todaySummary.pagiUploadCount}x)</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[#9A3412]">
                  <span className="rounded bg-[#FFEDD5] px-1.5 py-0.5 font-black">
                    S13 Siang (17–21)
                  </span>
                  <strong className="text-zinc-900">
                    {payload.todaySummary.siangPic || "Belum Diatur"}
                  </strong>
                  <span>({payload.todaySummary.siangUploadCount}x)</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-black text-emerald-900">
                  Patuh: {payload.summary.totalPatuhShifts}/
                  {payload.summary.totalElapsedShifts}
                </span>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-black text-zinc-800">
                  {payload.summary.totalUploadsInMonth} upload bulan ini
                </span>
                {payload.summary.totalMissedShifts > 0 && (
                  <span className="rounded-md bg-[#FFE4E6] px-2 py-0.5 font-black text-[#9F1239]">
                    {payload.summary.totalMissedShifts} kelewat
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Panel Generate Jadwal Adil (Collapsible) */}
          {isAdmin && showGenerateBox && (
            <form
              onSubmit={(e) => void handleGenerateFair(e)}
              className="flex flex-wrap items-end gap-3 rounded-2xl border-2 border-zinc-900 bg-[#EFF6FF] p-3.5 shadow-[3px_3px_0px_#18181B]"
            >
              <div className="space-y-1">
                <label className="block text-[11px] font-black uppercase text-zinc-700">
                  Mulai Tanggal (Fleksibel Tengah Bulan)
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

          {/* Panel Kelola Roster (Collapsible) */}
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
                    Riwayat Update &amp; Jadwal: {selectedDayRow.dayShort},{" "}
                    {formatTanggalIndo(selectedDayRow.tanggal)}
                  </h3>
                  {selectedDayRow.isToday && (
                    <span className="rounded bg-[#FFD100] px-1.5 py-0.5 text-[10px] font-black text-zinc-950">
                      HARI INI
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] font-semibold text-blue-100">
                  Klik panah untuk berpindah tanggal • Data audit langsung dari
                  aktivitas upload PIC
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
              {/* 2 Kartu Shift Hari Ini (Pagi P7 & Siang S13) */}
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      shiftCode: "PAGI" as const,
                      code: "P7",
                      title: "Shift Pagi (07:00 – 16:00 WIB)",
                      pic: selectedDayRow.pagiPic,
                      status: selectedDayRow.pagiStatus,
                      upCount: selectedDayRow.pagiUploadCount,
                      otherCount: selectedDayRow.pagiOtherCount,
                      jams: selectedDayRow.pagiJams,
                      uploaders: selectedDayRow.pagiUploaders,
                      rows: selectedDayRow.pagiRows,
                      cardBg: "bg-[#EFF6FF]",
                      badgeBg: "bg-[#DBEAFE] text-[#1E3A8A]",
                    },
                    {
                      shiftCode: "SIANG" as const,
                      code: "S13",
                      title: "Shift Siang (17:00 – 21:00 WIB)",
                      pic: selectedDayRow.siangPic,
                      status: selectedDayRow.siangStatus,
                      upCount: selectedDayRow.siangUploadCount,
                      otherCount: selectedDayRow.siangOtherCount,
                      jams: selectedDayRow.siangJams,
                      uploaders: selectedDayRow.siangUploaders,
                      rows: selectedDayRow.siangRows,
                      cardBg: "bg-[#FFF7ED]",
                      badgeBg: "bg-[#FFEDD5] text-[#9A3412]",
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
                          {s.code} • {s.title}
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
                            className="h-8 max-w-[155px] rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
                          >
                            <option value="">— Liburkan —</option>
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
                  Jam Tarikan Tercatat di Database ({selectedDayRow.ticketJams.length}{" "}
                  sesi)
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
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-xs font-black uppercase text-zinc-900">
                    <History className="h-4 w-4 text-[#00529B]" />
                    <span>
                      Riwayat Update Data PIC ({selectedDayLogs.length} sesi)
                    </span>
                  </h4>
                </div>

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

      {/* Workbook Spreadsheet Utama */}
      <div
        ref={sheetContainerRef}
        style={
          isFullMode
            ? { height: fullHeight ?? "calc(100dvh - 96px)" }
            : undefined
        }
        className="flex flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B]"
      >
        {/* Top Sheet Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-zinc-100 px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "schedule",
                  label: "Sheet1: Matriks Jadwal (1–31)",
                  icon: Calendar,
                },
                {
                  id: "compliance",
                  label: "Sheet2: Rekap Kepatuhan PIC",
                  icon: Award,
                },
                {
                  id: "logs",
                  label: `Sheet3: Riwayat Upload (${activityLogs.length})`,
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
              <>
                <div className="hidden items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-[10.5px] font-bold text-zinc-700 md:flex">
                  <span className="rounded bg-[#DBEAFE] px-1 font-black text-[#1E3A8A]">
                    P7
                  </span>
                  <span>Pagi</span>
                  <span className="rounded bg-[#FFEDD5] px-1 font-black text-[#9A3412]">
                    S13
                  </span>
                  <span>Siang</span>
                  <span className="rounded bg-[#558B2F] px-1 font-black text-white">
                    L
                  </span>
                  <span>Libur</span>
                </div>

                {filterPic !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setFilterPic("ALL")}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-900 bg-[#DBEAFE] px-2 text-[11px] font-black text-[#00529B]"
                  >
                    <span>PIC: {filterPic}</span>
                    <X className="h-3 w-3" />
                  </button>
                )}

                {isFullMode && (
                  <button
                    type="button"
                    onClick={() => void handleCopyAsImage()}
                    disabled={!payload || copyingImage}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2 text-[11px] font-black text-zinc-950"
                  >
                    <Copy className="h-3 w-3" />
                    <span>Salin Gambar</span>
                  </button>
                )}
              </>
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

        {/* Hint bar ringkas */}
        {subView === "schedule" && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-[#FFFDF5] px-3 py-1 text-[11px] font-semibold text-zinc-600">
            <span>
              <strong>Klik angka tanggal (1–31)</strong> untuk lihat{" "}
              <strong>Riwayat Update Data PIC</strong> hari itu.
              {isAdmin
                ? " Klik sel PIC untuk ubah P7/S13/L atau seret (drag) antar tanggal."
                : ""}
            </span>
            <span className="hidden text-[10.5px] font-bold text-[#00529B] sm:inline">
              Titik hijau/merah di sel menandakan status realisasi upload
            </span>
          </div>
        )}

        {loading && !payload ? (
          <div className="flex items-center justify-center gap-2 p-12">
            <Loader2 className="h-5 w-5 animate-spin text-[#00529B]" />
            <span className="text-xs font-bold text-zinc-600">
              Memuat matriks jadwal piket...
            </span>
          </div>
        ) : subView === "schedule" ? (
          <div className="relative flex-1 overflow-auto">
            <table className="w-full border-collapse text-center text-[11px]">
              <thead className="sticky top-0 z-20">
                {/* Row 1: Judul Bulan Merah + Header Total */}
                <tr>
                  <th
                    colSpan={2}
                    className="sticky left-0 z-30 border border-zinc-400 bg-[#FFFDF5] px-2 py-1 text-left text-[10.5px] font-black uppercase text-zinc-900"
                  >
                    Jadwal Upload SAPA
                  </th>
                  <th
                    colSpan={Math.max(dailyRows.length, 1)}
                    className="border border-red-900 bg-[#B91C1C] px-2 py-1 text-center text-xs font-black uppercase tracking-wide text-white"
                  >
                    {formatMonthTitleIndo(month)}
                  </th>
                  <th
                    rowSpan={3}
                    className="min-w-[52px] border border-zinc-400 bg-[#DBEAFE] px-1.5 py-1 text-[10px] font-black leading-tight text-[#1E3A8A]"
                  >
                    Total Pagi
                    <br />
                    (P7)
                  </th>
                  <th
                    rowSpan={3}
                    className="min-w-[52px] border border-zinc-400 bg-[#FFEDD5] px-1.5 py-1 text-[10px] font-black leading-tight text-[#9A3412]"
                  >
                    Total Siang
                    <br />
                    (S13)
                  </th>
                  <th
                    rowSpan={3}
                    className="min-w-[50px] border border-zinc-400 bg-[#558B2F] px-1.5 py-1 text-[10px] font-black leading-tight text-white"
                  >
                    Total Libur
                    <br />
                    (L)
                  </th>
                  <th
                    rowSpan={3}
                    className="min-w-[48px] border border-zinc-400 bg-[#6D28D9] px-1.5 py-1 text-[10px] font-black leading-tight text-white"
                  >
                    Total
                    <br />
                    Masuk
                  </th>
                  <th
                    rowSpan={3}
                    className="min-w-[48px] border border-zinc-400 bg-zinc-900 px-1.5 py-1 text-[10px] font-black leading-tight text-[#FFD100]"
                  >
                    %
                    <br />
                    Patuh
                  </th>
                </tr>

                {/* Row 2: Angka Tanggal 1..31 (Clickable!) */}
                <tr>
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-30 min-w-[68px] border border-red-900 bg-[#B91C1C] px-2 py-1 text-[10.5px] font-black text-white"
                  >
                    Regional
                  </th>
                  <th
                    rowSpan={2}
                    className="sticky left-[68px] z-30 min-w-[116px] border border-red-900 bg-[#B91C1C] px-2 py-1 text-left text-[10.5px] font-black text-white"
                  >
                    Nama PIC
                  </th>
                  {dailyRows.map((day) => {
                    const logCount = (logsByDate.get(day.tanggal) ?? []).length;
                    const hasIssue =
                      day.pagiStatus === "KELEWAT" ||
                      day.siangStatus === "KELEWAT";
                    return (
                      <th
                        key={day.tanggal}
                        onClick={() => setSelectedDetailDate(day.tanggal)}
                        title={`Klik untuk lihat riwayat update PIC tanggal ${day.tanggal}${logCount > 0 ? ` (${logCount} upload)` : ""}`}
                        className={`min-w-[33px] cursor-pointer border border-red-900 px-0.5 py-1 text-[11px] font-black transition select-none ${
                          day.isToday
                            ? "bg-[#FFD100] text-zinc-950 ring-2 ring-inset ring-zinc-900"
                            : "bg-[#B91C1C] text-white hover:bg-[#991B1B]"
                        }`}
                      >
                        <div className="flex flex-col items-center leading-none">
                          <span>{day.dayNum}</span>
                          {(logCount > 0 || hasIssue) && (
                            <span
                              className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                                hasIssue
                                  ? "bg-[#FECACA]"
                                  : day.isToday
                                    ? "bg-[#00529B]"
                                    : "bg-emerald-300"
                              }`}
                            />
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>

                {/* Row 3: Singkatan Hari (SN SL RB KM JM SB MG) */}
                <tr>
                  {dailyRows.map((day) => (
                    <th
                      key={`${day.tanggal}-dow`}
                      onClick={() => setSelectedDetailDate(day.tanggal)}
                      className={`cursor-pointer border border-zinc-700 px-0.5 py-0.5 text-[10px] font-black ${
                        day.isWeekend
                          ? "bg-[#DC2626] text-white"
                          : "bg-zinc-950 text-white"
                      }`}
                    >
                      {shortDayIndo2(day.dayShort)}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {displayedMatrixMembers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7 + dailyRows.length}
                      className="border border-zinc-300 p-8 text-center text-xs font-bold text-zinc-500"
                    >
                      Belum ada peserta piket terdaftar bulan ini.
                    </td>
                  </tr>
                ) : (
                  displayedMatrixMembers.map((member) => {
                    const comp = complianceByName.get(
                      member.nama.toUpperCase()
                    );
                    const isMine =
                      member.nama.toUpperCase() ===
                      currentUserName.toUpperCase();

                    let rowPagi = 0;
                    let rowSiang = 0;
                    let rowLibur = 0;

                    const dayCells = dailyRows.map((day) => {
                      const code = getScheduleCellCode(member, day);
                      if (code === "P7") rowPagi += 1;
                      else if (code === "S13") rowSiang += 1;
                      else if (code === "L") rowLibur += 1;

                      const shiftCode: "PAGI" | "SIANG" | null =
                        code === "P7"
                          ? "PAGI"
                          : code === "S13"
                            ? "SIANG"
                            : null;
                      const shiftStatus =
                        code === "P7"
                          ? day.pagiStatus
                          : code === "S13"
                            ? day.siangStatus
                            : null;

                      const dropKey = shiftCode
                        ? `${day.tanggal}:${shiftCode}`
                        : `${day.tanggal}:ANY`;
                      const isDropTarget =
                        isAdmin &&
                        draggingSlot &&
                        dragOverTarget === dropKey;

                      const isPopoverOpen =
                        cellPopover?.memberNama === member.nama &&
                        cellPopover?.tanggal === day.tanggal;

                      let cellStyle =
                        "bg-zinc-100 text-zinc-400 hover:bg-zinc-200";
                      if (code === "P7") {
                        cellStyle =
                          "bg-[#DBEAFE] text-[#1E3A8A] hover:bg-blue-200";
                      } else if (code === "S13") {
                        cellStyle =
                          "bg-[#FFEDD5] text-[#9A3412] hover:bg-orange-200";
                      } else if (code === "L") {
                        cellStyle =
                          "bg-[#558B2F] text-white hover:bg-[#4B7B28]";
                      }

                      const statusDotClass =
                        shiftStatus === "PATUH" ||
                        shiftStatus === "SUDAH_UPDATE"
                          ? "bg-emerald-500"
                          : shiftStatus === "KELEWAT"
                            ? "bg-[#E31E24]"
                            : shiftStatus === "MINIM"
                              ? "bg-amber-500"
                              : shiftStatus === "DIGANTIKAN"
                                ? "bg-purple-600"
                                : null;

                      return (
                        <td
                          key={`${member.nama}-${day.tanggal}`}
                          onDragOver={(e) => {
                            if (!isAdmin || !draggingSlot) return;
                            e.preventDefault();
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
                            if (!isAdmin || !draggingSlot) return;
                            e.preventDefault();
                            setDragOverTarget(null);
                            const targetShift =
                              shiftCode ?? draggingSlot.shiftCode;
                            if (code === "L" || code === "-") {
                              void assignShift(
                                day.tanggal,
                                draggingSlot.shiftCode,
                                member.nama
                              );
                            } else {
                              void swapShifts(
                                draggingSlot,
                                day.tanggal,
                                targetShift
                              );
                            }
                          }}
                          className={`relative border border-zinc-300 p-0 ${
                            day.isToday ? "ring-1 ring-inset ring-zinc-900" : ""
                          } ${isDropTarget ? "ring-2 ring-[#00529B]" : ""}`}
                        >
                          <button
                            type="button"
                            draggable={isAdmin && Boolean(shiftCode)}
                            onDragStart={(e) => {
                              if (!isAdmin || !shiftCode) return;
                              setDraggingSlot({
                                tanggal: day.tanggal,
                                shiftCode,
                                picNama: member.nama,
                              });
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDraggingSlot(null);
                              setDragOverTarget(null);
                            }}
                            onClick={() => {
                              if (isAdmin) {
                                setCellPopover((cur) =>
                                  cur?.memberNama === member.nama &&
                                  cur?.tanggal === day.tanggal
                                    ? null
                                    : {
                                        memberNama: member.nama,
                                        tanggal: day.tanggal,
                                        code,
                                      }
                                );
                              } else {
                                setSelectedDetailDate(day.tanggal);
                              }
                            }}
                            title={`${member.nama} • ${day.tanggal} (${code})${
                              shiftStatus
                                ? ` — ${statusMeta(shiftStatus).label}`
                                : ""
                            }`}
                            className={`relative flex h-[28px] w-full cursor-pointer items-center justify-center font-black transition select-none ${cellStyle}`}
                          >
                            <span>{code}</span>
                            {statusDotClass && (
                              <span
                                className={`absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full ${statusDotClass}`}
                              />
                            )}
                          </button>

                          {/* Inline Popover Admin untuk ubah P7 / S13 / L atau lihat riwayat */}
                          {isAdmin && isPopoverOpen && (
                            <div
                              data-schedule-popover
                              className="absolute top-full left-1/2 z-40 mt-1 w-48 -translate-x-1/2 rounded-xl border-2 border-zinc-900 bg-white p-1.5 text-left shadow-[4px_4px_0px_#18181B]"
                            >
                              <p className="border-b border-zinc-200 px-2 py-1 text-[10px] font-black uppercase text-zinc-700">
                                {member.nama} • {day.dayNum} {day.dayShort}
                              </p>
                              <div className="mt-1 space-y-1 text-[11px] font-bold">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void assignShift(
                                      day.tanggal,
                                      "PAGI",
                                      member.nama
                                    )
                                  }
                                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-[#1E3A8A] hover:bg-[#DBEAFE]"
                                >
                                  <span>Jadikan Shift Pagi</span>
                                  <span className="font-black">P7</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void assignShift(
                                      day.tanggal,
                                      "SIANG",
                                      member.nama
                                    )
                                  }
                                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-[#9A3412] hover:bg-[#FFEDD5]"
                                >
                                  <span>Jadikan Shift Siang</span>
                                  <span className="font-black">S13</span>
                                </button>
                                {shiftCode && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void assignShift(
                                        day.tanggal,
                                        shiftCode,
                                        ""
                                      )
                                    }
                                    className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-[#4D7C0F] hover:bg-lime-100"
                                  >
                                    <span>Kosongkan / Libur</span>
                                    <span className="font-black">L</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCellPopover(null);
                                    setSelectedDetailDate(day.tanggal);
                                  }}
                                  className="flex w-full items-center gap-1.5 border-t border-zinc-200 px-2 pt-1.5 pb-1 text-zinc-800 hover:text-[#00529B]"
                                >
                                  <History className="h-3 w-3" />
                                  <span>Lihat Riwayat Tanggal Ini</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </td>
                      );
                    });

                    const rowMasuk = rowPagi + rowSiang;
                    const pct = comp?.compliancePct ?? 100;

                    return (
                      <tr
                        key={member.nama}
                        className={
                          isMine
                            ? "bg-[#EFF6FF]/60"
                            : !member.isActive
                              ? "opacity-75"
                              : "bg-white hover:bg-zinc-50"
                        }
                      >
                        <td className="sticky left-0 z-10 border border-zinc-300 bg-white px-1.5 py-1 text-[10px] font-black text-zinc-700">
                          {member.regionLabel}
                        </td>
                        <td
                          onClick={() =>
                            setFilterPic((cur) =>
                              cur === member.nama.toUpperCase()
                                ? "ALL"
                                : member.nama.toUpperCase()
                            )
                          }
                          title="Klik untuk fokus / filter baris PIC ini"
                          className={`sticky left-[68px] z-10 cursor-pointer border border-zinc-300 px-2 py-1 text-left font-black ${
                            isMine
                              ? "bg-[#DBEAFE] text-[#00529B]"
                              : "bg-white text-zinc-900 hover:bg-[#FFF8D6]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate">{member.nama}</span>
                            {member.kategori === "MAGANG" && (
                              <span className="rounded bg-[#FFD100] px-1 text-[8.5px] font-black text-zinc-900">
                                MGG
                              </span>
                            )}
                          </div>
                        </td>

                        {dayCells}

                        <td className="border border-zinc-300 bg-[#EFF6FF] px-1 py-1 font-mono font-black text-[#1E3A8A]">
                          {rowPagi}
                        </td>
                        <td className="border border-zinc-300 bg-[#FFF7ED] px-1 py-1 font-mono font-black text-[#9A3412]">
                          {rowSiang}
                        </td>
                        <td className="border border-zinc-300 bg-lime-50 px-1 py-1 font-mono font-black text-[#3F6212]">
                          {rowLibur}
                        </td>
                        <td className="border border-zinc-300 bg-violet-50 px-1 py-1 font-mono font-black text-[#5B21B6]">
                          {rowMasuk}
                        </td>
                        <td
                          className={`border border-zinc-300 px-1 py-1 font-mono font-black ${
                            (comp?.kelewatCount ?? 0) > 0
                              ? "bg-[#FFE4E6] text-[#9F1239]"
                              : "bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          {pct}%
                        </td>
                      </tr>
                    );
                  })
                )}

                {/* Baris Ringkasan Bawah (persis seperti template gambar jadwal grup) */}
                {dailyRows.length > 0 && (
                  <>
                    {[
                      {
                        label: "Jumlah Shift Pagi (P7)",
                        values: dailySummaryStats.pagiCounts,
                        bg: "bg-[#EFF6FF]",
                      },
                      {
                        label: "Jumlah Shift Siang (S13)",
                        values: dailySummaryStats.siangCounts,
                        bg: "bg-[#FFF7ED]",
                      },
                      {
                        label: "Jumlah Personel Masuk",
                        values: dailySummaryStats.masukCounts,
                        bg: "bg-zinc-50",
                      },
                      {
                        label: "Jumlah Libur (L)",
                        values: dailySummaryStats.liburCounts,
                        bg: "bg-zinc-100",
                      },
                      {
                        label: "Upload Tercatat (Klik)",
                        values: dailySummaryStats.uploadCounts,
                        bg: "bg-emerald-50/70",
                        isUploadRow: true,
                      },
                    ].map((sr) => {
                      const rowSum = sr.values.reduce((acc, v) => acc + v, 0);
                      return (
                        <tr key={sr.label}>
                          <td
                            colSpan={2}
                            className="sticky left-0 z-10 border border-zinc-400 bg-zinc-200 px-2 py-1 text-left text-[10.5px] font-black text-zinc-900"
                          >
                            {sr.label}
                          </td>
                          {sr.values.map((val, dIdx) => {
                            const day = dailyRows[dIdx];
                            const warnZero = !sr.isUploadRow && sr.label !== "Jumlah Libur (L)" && val === 0;
                            return (
                              <td
                                key={`${sr.label}-${day.tanggal}`}
                                onClick={() => setSelectedDetailDate(day.tanggal)}
                                title={`Klik untuk lihat detail ${day.tanggal}`}
                                className={`cursor-pointer border border-zinc-300 px-0.5 py-1 font-mono font-black ${
                                  warnZero
                                    ? "bg-[#FECACA] text-[#991B1B]"
                                    : sr.isUploadRow && val > 0
                                      ? "bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                                      : sr.bg
                                }`}
                              >
                                {sr.isUploadRow && val > 0 ? `${val}x` : val}
                              </td>
                            );
                          })}
                          <td
                            colSpan={5}
                            className="border border-zinc-300 bg-zinc-100 px-2 py-1 text-right font-mono text-[10.5px] font-black text-zinc-800"
                          >
                            Total: {rowSum}
                          </td>
                        </tr>
                      );
                    })}
                  </>
                )}
              </tbody>
            </table>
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
                    Pagi (P7)
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    Siang (S13)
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
