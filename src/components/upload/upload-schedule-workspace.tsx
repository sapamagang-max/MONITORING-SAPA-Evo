"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  GripVertical,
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
import { formatTanggalIndo, getTodayDateWIB } from "@/lib/utils";
import type {
  DailyShiftAuditRow,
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
type DayFilter = "ALL" | "UPCOMING" | "ISSUES";

interface DragPayload {
  tanggal: string;
  shiftCode: "PAGI" | "SIANG";
  picNama: string;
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
  const [dayFilter, setDayFilter] = useState<DayFilter>("ALL");
  const [filterPic, setFilterPic] = useState<string>("ALL");
  const [isFullMode, setIsFullMode] = useState(false);
  const sheetContainerRef = useRef<HTMLDivElement | null>(null);
  const [fullHeight, setFullHeight] = useState<number | null>(null);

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
          { cache: "no-store" }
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
      if (e.key === "Escape") setIsFullMode(false);
    }
    window.addEventListener("keydown", onEsc);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", onEsc);
    };
  }, [isFullMode]);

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

  const filteredDailyRows = useMemo(() => {
    return dailyRows.filter((row) => {
      if (filterPic !== "ALL") {
        const matchPagi = row.pagiPic?.toUpperCase() === filterPic;
        const matchSiang = row.siangPic?.toUpperCase() === filterPic;
        const matchUp =
          row.pagiUploaders.includes(filterPic) ||
          row.siangUploaders.includes(filterPic);
        if (!matchPagi && !matchSiang && !matchUp) return false;
      }
      if (dayFilter === "UPCOMING") {
        return row.isToday || row.isFuture;
      }
      if (dayFilter === "ISSUES") {
        return (
          row.pagiStatus === "KELEWAT" ||
          row.pagiStatus === "MINIM" ||
          row.pagiStatus === "DIGANTIKAN" ||
          row.siangStatus === "KELEWAT" ||
          row.siangStatus === "MINIM" ||
          row.siangStatus === "DIGANTIKAN"
        );
      }
      return true;
    });
  }, [dailyRows, filterPic, dayFilter]);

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
          ? `Jadwal ${tanggal} (${shiftCode}) diatur ke ${picNama}.`
          : `Slot ${tanggal} (${shiftCode}) dikosongkan.`
      );
      await fetchSchedule({ silent: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function swapShifts(from: DragPayload, toTanggal: string, toShift: "PAGI" | "SIANG") {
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
            action: "Coba seret ulang atau pilih lewat dropdown.",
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
      Kategori: c.kategori,
      Status: c.isActive ? "Aktif" : "Keluar / Nonaktif",
      "Masuk Mulai": c.activeFrom ?? "-",
      "Keluar Mulai": c.inactiveFrom ?? "-",
      "Jadwal Pagi (Bulan)": c.jadwalPagiBulan,
      "Jadwal Siang (Bulan)": c.jadwalSiangBulan,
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
      "PIC Shift Pagi (07:00-16:00)": d.pagiPic ?? "-",
      "Kategori Pagi": d.pagiKategori ?? "-",
      "Status Pagi": statusMeta(d.pagiStatus).label,
      "Upload Pagi (Sesuai/Bantu)": `${d.pagiUploadCount}/${d.pagiOtherCount}`,
      "Jam Upload Pagi": d.pagiJams.join(", ") || "-",
      "Pengupload Pagi": d.pagiUploaders.join(", ") || "-",
      "Baris Data Pagi": d.pagiRows,
      "PIC Shift Siang (17:00-21:00)": d.siangPic ?? "-",
      "Kategori Siang": d.siangKategori ?? "-",
      "Status Siang": statusMeta(d.siangStatus).label,
      "Upload Siang (Sesuai/Bantu)": `${d.siangUploadCount}/${d.siangOtherCount}`,
      "Jam Upload Siang": d.siangJams.join(", ") || "-",
      "Pengupload Siang": d.siangUploaders.join(", ") || "-",
      "Baris Data Siang": d.siangRows,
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
      "Kategori",
      "Status",
      "Masuk",
      "Keluar",
      "Jadwal Pagi",
      "Jadwal Siang",
      "Total Jadwal Berlalu",
      "Terlaksana",
      "Lengkap (>=2x)",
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
      c.kategori,
      c.isActive ? "Aktif" : "Nonaktif",
      c.activeFrom ?? "",
      c.inactiveFrom ?? "",
      c.jadwalPagiBulan,
      c.jadwalSiangBulan,
      c.jadwalElapsed,
      c.terlaksanaCount,
      c.lengkapCount,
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

  function renderShiftCell(
    row: DailyShiftAuditRow,
    shiftCode: "PAGI" | "SIANG"
  ) {
    const isPagi = shiftCode === "PAGI";
    const picNama = isPagi ? row.pagiPic : row.siangPic;
    const picKat = isPagi ? row.pagiKategori : row.siangKategori;
    const status = isPagi ? row.pagiStatus : row.siangStatus;
    const upCount = isPagi ? row.pagiUploadCount : row.siangUploadCount;
    const otherCount = isPagi ? row.pagiOtherCount : row.siangOtherCount;
    const jams = isPagi ? row.pagiJams : row.siangJams;
    const uploaders = isPagi ? row.pagiUploaders : row.siangUploaders;
    const meta = statusMeta(status);
    const cellKey = `${row.tanggal}:${shiftCode}`;
    const isDropTarget = dragOverTarget === cellKey;
    const selectable = selectableMembersForDate(row.tanggal);
    const isMine =
      picNama && picNama.toUpperCase() === currentUserName.toUpperCase();

    return (
      <div
        onDragOver={(e) => {
          if (!isAdmin || !draggingSlot) return;
          e.preventDefault();
          if (dragOverTarget !== cellKey) setDragOverTarget(cellKey);
        }}
        onDragLeave={() => {
          if (dragOverTarget === cellKey) setDragOverTarget(null);
        }}
        onDrop={(e) => {
          if (!isAdmin) return;
          e.preventDefault();
          setDragOverTarget(null);
          if (draggingSlot) {
            void swapShifts(draggingSlot, row.tanggal, shiftCode);
          }
        }}
        className={`flex flex-col gap-1.5 rounded-xl border-2 p-2 transition ${
          isDropTarget
            ? "border-dashed border-[#00529B] bg-[#DBEAFE]"
            : isMine
              ? "border-[#00529B] bg-[#EFF6FF]"
              : "border-zinc-200 bg-white"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          {picNama ? (
            <div
              draggable={isAdmin}
              onDragStart={(e) => {
                if (!isAdmin) return;
                setDraggingSlot({
                  tanggal: row.tanggal,
                  shiftCode,
                  picNama,
                });
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragEnd={() => {
                setDraggingSlot(null);
                setDragOverTarget(null);
              }}
              title={
                isAdmin
                  ? "Seret (drag) nama ini ke tanggal/shift lain untuk pindah atau tukar"
                  : undefined
              }
              className={`inline-flex max-w-[165px] items-center gap-1 rounded-lg border border-zinc-900 px-2 py-0.5 text-xs font-black ${
                isAdmin ? "cursor-grab active:cursor-grabbing" : ""
              } ${
                picKat === "MAGANG"
                  ? "bg-[#FFF8D6] text-amber-950"
                  : "bg-[#FFD100] text-zinc-900"
              }`}
            >
              {isAdmin && (
                <GripVertical className="h-3 w-3 shrink-0 text-zinc-600" />
              )}
              <span className="truncate">{picNama}</span>
              <span className="rounded bg-white/80 px-1 text-[9px] font-extrabold text-zinc-700">
                {picKat || "PIC"}
              </span>
            </div>
          ) : (
            <span className="text-[11px] font-bold italic text-zinc-400">
              Belum ada PIC
            </span>
          )}

          {isAdmin && (
            <select
              value={picNama ?? ""}
              disabled={busyKey === cellKey}
              aria-label={`Pilih PIC ${row.tanggal} ${shiftCode}`}
              onChange={(e) =>
                void assignShift(row.tanggal, shiftCode, e.target.value)
              }
              className="h-7 max-w-[125px] rounded-md border border-zinc-300 bg-zinc-50 px-1.5 text-[11px] font-bold text-zinc-800 hover:border-zinc-900"
            >
              <option value="">— Pilih —</option>
              {picNama &&
                !selectable.some(
                  (m) => m.nama.toUpperCase() === picNama.toUpperCase()
                ) && <option value={picNama}>{picNama} (Lama)</option>}
              {selectable.map((m) => (
                <option key={m.id} value={m.nama}>
                  {m.nama} ({m.kategori})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-black ${meta.className}`}
          >
            {status === "PATUH" || status === "SUDAH_UPDATE" ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : status === "KELEWAT" ? (
              <Ban className="h-3 w-3" />
            ) : status === "MINIM" ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <Clock className="h-3 w-3" />
            )}
            <span>{meta.label}</span>
          </span>

          {(upCount > 0 || otherCount > 0) && (
            <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-zinc-800">
              {upCount > 0 ? `${upCount}x` : ""}
              {otherCount > 0 ? ` +${otherCount} bantu` : ""} ({jams.join(", ")})
            </span>
          )}

          {otherCount > 0 && uploaders.length > 0 && (
            <span className="text-[10px] font-semibold text-purple-800">
              oleh {uploaders.join(", ")}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!isFullMode && (
        <>
          {/* Header & Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-zinc-900 bg-white p-3.5 shadow-[3px_3px_0px_#18181B]">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  if (e.target.value) setMonth(e.target.value);
                }}
                className="h-9 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-3 text-xs font-black text-zinc-900"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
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
                <span>Refresh</span>
              </Button>

              <div className="hidden items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-700 xl:flex">
                <Clock className="h-3.5 w-3.5 text-[#00529B]" />
                <span>Pagi: 07:00–16:00</span>
                <span>•</span>
                <span>Siang: 17:00–21:00 WIB</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                    <span>Generate Jadwal Adil</span>
                  </Button>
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
                </>
              )}

              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="bg-[#107C41] text-white hover:bg-emerald-800"
                onClick={() => void handleExportExcel()}
                disabled={!payload}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Export Excel</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleExportCsv}
                disabled={!payload}
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </Button>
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

          {notice && (
            <AlertBanner
              variant="success"
              title={notice}
            />
          )}

          {!isAdmin && (
            <AlertBanner
              variant="info"
              title="Mode Lihat Jadwal & Kepatuhan"
              description="Anda dapat memantau jadwal piket Shift Pagi (07:00–16:00) & Shift Siang (17:00–21:00) serta meng-export laporan. Pengubahan jadwal atau roster dilakukan oleh Super Admin."
            />
          )}

          {/* Panel Generate Jadwal Adil */}
          {isAdmin && showGenerateBox && (
            <form
              onSubmit={(e) => void handleGenerateFair(e)}
              className="flex flex-wrap items-end gap-3 rounded-2xl border-2 border-zinc-900 bg-[#EFF6FF] p-4 shadow-[3px_3px_0px_#18181B]"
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

              <label className="inline-flex h-9 items-center gap-2 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold text-zinc-900 cursor-pointer">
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
              <p className="w-full text-[11px] font-semibold text-zinc-600">
                Algoritma membagi Shift Pagi (07:00–16:00) dan Siang (17:00–21:00) secara kumulatif adil sepanjang bulan, mencegah 1 orang pegang Pagi &amp; Siang di hari yang sama, dan menghitung histori hari sebelumnya saat rebalance tengah bulan.
              </p>
            </form>
          )}

          {/* Panel Tambah PIC / Anak Magang Baru Tengah Bulan */}
          {isAdmin && showAddMember && (
            <form
              onSubmit={(e) => void handleAddMember(e)}
              className="flex flex-wrap items-end gap-3 rounded-2xl border-2 border-zinc-900 bg-[#FFF8D6] p-4 shadow-[3px_3px_0px_#18181B]"
            >
              <div className="space-y-1">
                <label className="block text-[11px] font-black uppercase text-zinc-700">
                  Pilih Akun Terdaftar (Opsional)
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
                  className="h-9 min-w-[180px] rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
                >
                  <option value="">— Ketik Manual / Baru —</option>
                  {(payload?.registeredUsers ?? []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nama} ({u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-black uppercase text-zinc-700">
                  Nama PIC / Anak Magang
                </label>
                <input
                  type="text"
                  required
                  value={newNama}
                  onChange={(e) => setNewNama(e.target.value)}
                  placeholder="Contoh: BUDI (MAGANG)"
                  className="h-9 min-w-[190px] rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-black uppercase text-zinc-700">
                  Kategori
                </label>
                <select
                  value={newKategori}
                  onChange={(e) =>
                    setNewKategori(e.target.value as "PIC" | "MAGANG")
                  }
                  className="h-9 rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
                >
                  <option value="MAGANG">Anak Magang</option>
                  <option value="PIC">PIC Utama / Tetap</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-black uppercase text-zinc-700">
                  Aktif Mulai Tanggal
                </label>
                <input
                  type="date"
                  value={newActiveFrom}
                  onChange={(e) => setNewActiveFrom(e.target.value)}
                  className="h-9 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold"
                />
              </div>

              <label className="inline-flex h-9 items-center gap-2 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAutoRebalance}
                  onChange={(e) => setNewAutoRebalance(e.target.checked)}
                />
                <span>Otomatis bagi ulang jadwal sisa bulan</span>
              </label>

              <Button
                type="submit"
                size="sm"
                variant="secondary"
                className="bg-[#107C41] text-white hover:bg-emerald-800"
                disabled={busyKey === "add-member"}
              >
                {busyKey === "add-member" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Simpan Peserta</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowAddMember(false)}
              >
                Batal
              </Button>
            </form>
          )}

          {/* KPI Summary Strip */}
          {payload && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-2xl border-2 border-zinc-900 bg-white p-3 shadow-[2px_2px_0px_#18181B]">
                <p className="text-[10.5px] font-black uppercase text-zinc-500">
                  Peserta Piket Aktif
                </p>
                <p className="mt-1 text-2xl font-black text-zinc-900">
                  {payload.summary.activeMemberCount}
                </p>
                <p className="text-[10px] font-bold text-zinc-500">
                  PIC &amp; Anak Magang
                </p>
              </div>
              <div className="rounded-2xl border-2 border-zinc-900 bg-[#EFF6FF] p-3 shadow-[2px_2px_0px_#18181B]">
                <p className="text-[10.5px] font-black uppercase text-[#00529B]">
                  Pagi Hari Ini (07–16)
                </p>
                <p className="mt-1 truncate text-lg font-black text-zinc-900">
                  {payload.todaySummary.pagiPic || "Belum Diatur"}
                </p>
                <p className="text-[10px] font-bold text-zinc-600">
                  Update hari ini: {payload.todaySummary.pagiUploadCount}x
                </p>
              </div>
              <div className="rounded-2xl border-2 border-zinc-900 bg-[#FFF8D6] p-3 shadow-[2px_2px_0px_#18181B]">
                <p className="text-[10.5px] font-black uppercase text-amber-900">
                  Siang Hari Ini (17–21)
                </p>
                <p className="mt-1 truncate text-lg font-black text-zinc-900">
                  {payload.todaySummary.siangPic || "Belum Diatur"}
                </p>
                <p className="text-[10px] font-bold text-zinc-600">
                  Update hari ini: {payload.todaySummary.siangUploadCount}x
                </p>
              </div>
              <div className="rounded-2xl border-2 border-zinc-900 bg-emerald-50 p-3 shadow-[2px_2px_0px_#18181B]">
                <p className="text-[10.5px] font-black uppercase text-emerald-800">
                  Shift Terlaksana
                </p>
                <p className="mt-1 text-2xl font-black text-emerald-900">
                  {payload.summary.totalPatuhShifts}
                  <span className="text-sm font-bold text-emerald-700">
                    /{payload.summary.totalElapsedShifts}
                  </span>
                </p>
                <p className="text-[10px] font-bold text-emerald-800">
                  {payload.summary.totalUploadsInMonth} kali upload bulan ini
                </p>
              </div>
              <div className="rounded-2xl border-2 border-zinc-900 bg-[#FFE4E6] p-3 shadow-[2px_2px_0px_#18181B]">
                <p className="text-[10.5px] font-black uppercase text-[#9F1239]">
                  Shift Kelewat
                </p>
                <p className="mt-1 text-2xl font-black text-[#E31E24]">
                  {payload.summary.totalMissedShifts}
                </p>
                <p className="text-[10px] font-bold text-[#9F1239]">
                  0x upload saat jadwal lewat
                </p>
              </div>
            </div>
          )}

          {/* Daftar Roster PIC & Anak Magang */}
          <div className="rounded-2xl border-2 border-zinc-900 bg-white p-3.5 shadow-[3px_3px_0px_#18181B]">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#00529B]" />
                <h2 className="text-xs font-black uppercase tracking-wide text-zinc-900">
                  Daftar PIC &amp; Anak Magang Bulan Ini (Kelola Tengah Bulan)
                </h2>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void handleSyncUsers()}
                  disabled={busyKey === "sync-users"}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-900 bg-zinc-100 px-2.5 text-[11px] font-black text-zinc-800 hover:bg-[#FFF8D6]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Sinkron Akun PIC Aktif</span>
                </button>
              )}
            </div>

            {members.length === 0 ? (
              <p className="text-xs font-semibold text-zinc-500">
                Belum ada peserta terdaftar. Klik &ldquo;Tambah PIC / Magang&rdquo; atau &ldquo;Sinkron Akun PIC Aktif&rdquo;.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {members.map((m) => {
                  const comp = complianceByName.get(m.nama.toUpperCase());
                  const hasExit = Boolean(m.inactiveFrom);
                  const isActiveFilter = filterPic === m.nama.toUpperCase();
                  return (
                    <div
                      key={m.id}
                      className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-xs ${
                        !m.isActive
                          ? "border-zinc-300 bg-zinc-100 opacity-75"
                          : isActiveFilter
                            ? "border-zinc-900 bg-[#DBEAFE]"
                            : "border-zinc-900 bg-[#FFFDF5]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setFilterPic((cur) =>
                            cur === m.nama.toUpperCase()
                              ? "ALL"
                              : m.nama.toUpperCase()
                          )
                        }
                        title="Klik untuk memfilter jadwal PIC ini"
                        className="flex items-center gap-1.5 text-left"
                      >
                        <span className="font-black text-zinc-900">
                          {m.nama}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9.5px] font-black ${
                            m.kategori === "MAGANG"
                              ? "bg-[#FFD100] text-zinc-900"
                              : "bg-[#00529B] text-white"
                          }`}
                        >
                          {m.kategori}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-zinc-600">
                          P:{comp?.jadwalPagiBulan ?? 0} S:{comp?.jadwalSiangBulan ?? 0}
                        </span>
                        {comp && comp.kelewatCount > 0 && (
                          <span className="rounded bg-[#FFE4E6] px-1 text-[9.5px] font-black text-[#9F1239]">
                            {comp.kelewatCount} kelewat
                          </span>
                        )}
                      </button>

                      {hasExit && (
                        <span className="text-[10px] font-bold text-amber-800">
                          Keluar {m.inactiveFrom}
                        </span>
                      )}

                      {isAdmin && (
                        <div className="flex items-center gap-1 border-l border-zinc-300 pl-1.5">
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
                            title="Atur tanggal keluar tengah bulan & redistribusi jadwal"
                            className="rounded p-1 text-amber-700 hover:bg-amber-100"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteMember(m)}
                            disabled={busyKey === `del:${m.id}`}
                            title="Hapus dari roster piket"
                            className="rounded p-1 text-[#E31E24] hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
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
              <p className="text-[11px] font-semibold text-zinc-500">
                Histori jadwal &amp; upload sebelum tanggal ini tetap aman tersimpan untuk laporan atasan.
              </p>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={deactivateClearFuture}
                onChange={(e) => setDeactivateClearFuture(e.target.checked)}
              />
              <span>Hapus slot jadwal orang ini mulai tanggal efektif di atas</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-bold text-zinc-800 cursor-pointer">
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
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-zinc-100 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "schedule",
                  label: "Sheet1: Jadwal & Realisasi Harian",
                  icon: Calendar,
                },
                {
                  id: "compliance",
                  label: "Sheet2: Rekap Kepatuhan PIC (Atasan)",
                  icon: Award,
                },
                {
                  id: "logs",
                  label: `Sheet3: Riwayat Upload Detail (${activityLogs.length})`,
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
                  className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-black transition cursor-pointer ${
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
            {subView === "schedule" && (
              <>
                <select
                  value={dayFilter}
                  onChange={(e) => setDayFilter(e.target.value as DayFilter)}
                  className="h-7 rounded-lg border border-zinc-900 bg-white px-2 text-[11px] font-black"
                >
                  <option value="ALL">Semua Tanggal</option>
                  <option value="UPCOMING">Hari Ini &amp; Mendatang</option>
                  <option value="ISSUES">Hanya Kelewat / Kurang Rutin</option>
                </select>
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
              </>
            )}

            <button
              type="button"
              onClick={() => setIsFullMode((v) => !v)}
              className={`inline-flex h-7 items-center gap-1 rounded-lg border-2 border-zinc-900 px-2.5 text-[11px] font-black transition cursor-pointer ${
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

        {/* Instruction hint */}
        {subView === "schedule" && isAdmin && (
          <div className="shrink-0 border-b border-zinc-200 bg-[#FFFDF5] px-3 py-1.5 text-[11px] font-bold text-zinc-600">
            Tips edit cepat: <strong>Seret (Drag &amp; Drop)</strong> nama PIC ke tanggal/shift lain untuk memindahkan atau menukar, atau pilih langsung lewat dropdown di masing-masing sel.
          </div>
        )}

        {loading && !payload ? (
          <div className="flex items-center justify-center gap-2 p-12">
            <Loader2 className="h-5 w-5 animate-spin text-[#00529B]" />
            <span className="text-xs font-bold text-zinc-600">
              Memuat jadwal piket &amp; rekap upload...
            </span>
          </div>
        ) : subView === "schedule" ? (
          <div className="flex-1 overflow-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-zinc-900 text-white">
                <tr>
                  <th className="w-[155px] border-r border-zinc-700 px-3 py-2.5 text-[11px] font-black uppercase">
                    Tanggal / Hari
                  </th>
                  <th className="border-r border-zinc-700 px-3 py-2.5 text-[11px] font-black uppercase text-[#FFD100]">
                    Shift Pagi (07:00 – 16:00 WIB) — PIC Utama
                  </th>
                  <th className="border-r border-zinc-700 px-3 py-2.5 text-[11px] font-black uppercase text-emerald-300">
                    Shift Siang (17:00 – 21:00 WIB)
                  </th>
                  <th className="w-[190px] px-3 py-2.5 text-[11px] font-black uppercase">
                    Jam Data DB
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filteredDailyRows.map((row) => (
                  <tr
                    key={row.tanggal}
                    className={
                      row.isToday
                        ? "bg-[#EFF6FF]/60"
                        : row.isWeekend
                          ? "bg-amber-50/40"
                          : "bg-white hover:bg-zinc-50"
                    }
                  >
                    <td className="border-r border-zinc-200 px-3 py-2 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-black text-zinc-900">
                          {row.tanggal}
                        </span>
                        {row.isToday && (
                          <Badge variant="info" className="text-[9px]">
                            HARI INI
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] font-bold text-zinc-600">
                        {row.dayShort}, {formatTanggalIndo(row.tanggal)}
                      </p>
                    </td>
                    <td className="border-r border-zinc-200 p-2 align-top">
                      {renderShiftCell(row, "PAGI")}
                    </td>
                    <td className="border-r border-zinc-200 p-2 align-top">
                      {renderShiftCell(row, "SIANG")}
                    </td>
                    <td className="px-3 py-2 align-top">
                      {row.ticketJams.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.ticketJams.map((jam) => (
                            <span
                              key={jam}
                              className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-800"
                            >
                              {jam}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-zinc-400">
                          -
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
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
                    Periode Aktif
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    Pagi
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    Siang
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase">
                    Sudah Berlalu
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase text-emerald-300">
                    Terlaksana
                  </th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-black uppercase text-amber-300">
                    Kurang Rutin (1x)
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
                    Penilaian Atasan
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
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        {c.activeFrom ?? "-"}
                        {c.inactiveFrom ? ` → keluar ${c.inactiveFrom}` : " (Aktif)"}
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
                Belum ada riwayat upload data tercatat pada bulan {month}. Setiap klik Upload Data Pesanan akan otomatis masuk ke log ini.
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
                    <tr key={l.id} className="bg-white hover:bg-blue-50/30">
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
                        +{l.insertedCount} / ~{l.updatedCount} / ={l.unchangedCount}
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
