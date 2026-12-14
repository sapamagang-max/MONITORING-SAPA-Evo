"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  CheckSquare,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  Printer,
  Square,
  Trash2,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { AnalyticsSimpleSummary } from "@/components/admin/analytics-simple-summary";
import { DriveArchivePanel } from "@/components/admin/drive-archive-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import type { FriendlyError } from "@/lib/error-messages";
import { HELP_CONTENT } from "@/lib/help-content";
import { formatJamColon, getTodayDateWIB } from "@/lib/utils";
import type { MonitoringTicket } from "@/types/database";

function getDateDaysAgo(days: number): string {
  const today = new Date(`${getTodayDateWIB()}T00:00:00+07:00`);
  today.setDate(today.getDate() - days);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(today);
}

interface ExportColumnDef {
  key: string;
  label: string;
  group: "core" | "toko" | "order" | "penanganan" | "riwayat";
  getValue: (row: MonitoringTicket) => string | number | boolean;
}

const EXPORT_COLUMNS: ExportColumnDef[] = [
  { key: "tanggal", label: "Tanggal", group: "core", getValue: (r) => r.tanggal },
  {
    key: "jam",
    label: "Jam Tarikan",
    group: "core",
    getValue: (r) => formatJamColon(r.jam),
  },
  {
    key: "first_jam",
    label: "Jam Awal Muncul",
    group: "riwayat",
    getValue: (r) => r.first_jam ?? formatJamColon(r.jam),
  },
  {
    key: "last_jam",
    label: "Jam Terakhir Muncul",
    group: "riwayat",
    getValue: (r) => r.last_jam ?? formatJamColon(r.jam),
  },
  {
    key: "jam_count",
    label: "Jml Kemunculan",
    group: "riwayat",
    getValue: (r) => r.jam_count ?? 1,
  },
  {
    key: "jam_history",
    label: "Riwayat Semua Jam",
    group: "riwayat",
    getValue: (r) =>
      r.jam_history && r.jam_history.length > 0
        ? r.jam_history.join(", ")
        : formatJamColon(r.jam),
  },
  { key: "tipe", label: "Tipe", group: "core", getValue: (r) => r.tipe },
  { key: "shipment", label: "No. Shipment", group: "core", getValue: (r) => r.shipment },
  { key: "cabang", label: "Cabang", group: "toko", getValue: (r) => r.cabang ?? "" },
  { key: "region", label: "Region", group: "toko", getValue: (r) => r.region ?? "" },
  { key: "kode_toko", label: "Kode Toko", group: "toko", getValue: (r) => r.kode_toko ?? "" },
  { key: "nama_toko", label: "Nama Toko", group: "toko", getValue: (r) => r.nama_toko ?? "" },
  { key: "nama_ac", label: "Nama AC", group: "toko", getValue: (r) => r.nama_ac ?? "" },
  { key: "no_ac", label: "No. WA AC", group: "toko", getValue: (r) => r.no_ac ?? "" },
  { key: "nama_am", label: "Nama AM", group: "toko", getValue: (r) => r.nama_am ?? "" },
  { key: "no_am", label: "No. WA AM", group: "toko", getValue: (r) => r.no_am ?? "" },
  {
    key: "nama_konsumen",
    label: "Nama Konsumen",
    group: "order",
    getValue: (r) => r.nama_konsumen ?? "",
  },
  { key: "payment", label: "Payment", group: "order", getValue: (r) => r.payment ?? "" },
  {
    key: "status_order_pusat",
    label: "Status Order Pusat",
    group: "order",
    getValue: (r) => r.status_order_pusat ?? "",
  },
  { key: "order_type", label: "Order Type", group: "order", getValue: (r) => r.order_type ?? "" },
  { key: "ship_date", label: "Ship Date", group: "order", getValue: (r) => r.ship_date ?? "" },
  { key: "ship_hour", label: "Ship Hour", group: "order", getValue: (r) => r.ship_hour ?? "" },
  { key: "sla", label: "SLA", group: "order", getValue: (r) => r.sla ?? "" },
  { key: "pod_ac", label: "POD AC", group: "order", getValue: (r) => r.pod_ac ?? "" },
  { key: "apv_am", label: "APV AM", group: "order", getValue: (r) => r.apv_am ?? "" },
  { key: "gli", label: "GLI", group: "order", getValue: (r) => (r.gli ? "Ya" : "Tidak") },
  { key: "pic", label: "PIC", group: "penanganan", getValue: (r) => r.pic ?? "" },
  { key: "status", label: "Status PIC", group: "penanganan", getValue: (r) => r.status },
  {
    key: "grouping",
    label: "Grouping Kendala",
    group: "penanganan",
    getValue: (r) => r.grouping ?? "",
  },
  {
    key: "kendala",
    label: "Kendala / Catatan",
    group: "penanganan",
    getValue: (r) => r.kendala ?? "",
  },
  {
    key: "kondisi_motor",
    label: "Kondisi Motor",
    group: "penanganan",
    getValue: (r) => r.kondisi_motor ?? "",
  },
  {
    key: "jumlah_personil",
    label: "Jml Personil",
    group: "penanganan",
    getValue: (r) => r.jumlah_personil ?? "",
  },
  {
    key: "nama_pejabat",
    label: "Nama Pejabat / Pelapor",
    group: "penanganan",
    getValue: (r) => r.nama_pejabat ?? "",
  },
  {
    key: "status_konfirmasi_toko",
    label: "Status Konfirmasi Toko",
    group: "penanganan",
    getValue: (r) => r.status_konfirmasi_toko ?? "",
  },
  {
    key: "input_pusat_bantuan",
    label: "Input Pusat Bantuan",
    group: "penanganan",
    getValue: (r) => r.input_pusat_bantuan ?? "",
  },
  {
    key: "kategori_pusat_bantuan",
    label: "Kategori Pusat Bantuan",
    group: "penanganan",
    getValue: (r) => r.kategori_pusat_bantuan ?? "",
  },
  {
    key: "input_admin_tools",
    label: "Input Admin Tools",
    group: "penanganan",
    getValue: (r) => r.input_admin_tools ?? "",
  },
  {
    key: "updated_by",
    label: "Diperbarui Oleh",
    group: "penanganan",
    getValue: (r) => r.updated_by ?? "",
  },
  {
    key: "updated_at",
    label: "Waktu Update",
    group: "penanganan",
    getValue: (r) => r.updated_at,
  },
  { key: "id", label: "ID Baris", group: "core", getValue: (r) => r.id },
];

const RINGKAS_COLUMN_KEYS = new Set([
  "tanggal",
  "jam",
  "tipe",
  "shipment",
  "cabang",
  "kode_toko",
  "nama_toko",
  "nama_ac",
  "nama_konsumen",
  "sla",
  "status_order_pusat",
  "pic",
  "status",
  "grouping",
  "kendala",
  "updated_by",
]);

const KENDALA_AUDIT_KEYS = new Set([
  "tanggal",
  "first_jam",
  "last_jam",
  "jam_count",
  "tipe",
  "shipment",
  "cabang",
  "kode_toko",
  "nama_toko",
  "nama_ac",
  "nama_am",
  "sla",
  "status",
  "grouping",
  "kendala",
  "kondisi_motor",
  "jumlah_personil",
  "nama_pejabat",
  "status_konfirmasi_toko",
  "input_pusat_bantuan",
  "kategori_pusat_bantuan",
  "updated_by",
  "updated_at",
]);

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CleanupTab() {
  const today = useMemo(() => getTodayDateWIB(), []);
  const [beforeDate, setBeforeDate] = useState<string>(() => getDateDaysAgo(7));
  const [totalTickets, setTotalTickets] = useState<number | null>(null);
  const [olderCount, setOlderCount] = useState<number | null>(null);
  const [totalLogs, setTotalLogs] = useState<number | null>(null);
  const [olderLogsCount, setOlderLogsCount] = useState<number | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [loadingStats, setLoadingStats] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState<FriendlyError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // State Export Data Rinci
  const [exportBranches, setExportBranches] = useState<string[]>([]);
  const [exportPics, setExportPics] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState<string>(() => getDateDaysAgo(7));
  const [dateTo, setDateTo] = useState<string>(() => getTodayDateWIB());
  const [exportMode, setExportMode] = useState<"unique" | "raw">("unique");
  const [exportCabang, setExportCabang] = useState("ALL");
  const [exportPic, setExportPic] = useState("ALL");
  const [exportTipe, setExportTipe] = useState<"ALL" | "DS" | "REG">("ALL");
  const [exportStatus, setExportStatus] = useState("ALL");
  const [sampaiTujuanMode, setSampaiTujuanMode] = useState<
    "all" | "only" | "exclude"
  >("all");
  const [exportSearch, setExportSearch] = useState("");
  const [selectedColumns, setSelectedColumns] = useState<string[]>(() =>
    EXPORT_COLUMNS.map((c) => c.key)
  );
  const [showColumnPicker, setShowColumnPicker] = useState(false);
  const [loadingExport, setLoadingExport] = useState(false);
  const [exportRows, setExportRows] = useState<MonitoringTicket[] | null>(null);
  const [exportMeta, setExportMeta] = useState<{
    rawFetched: number;
    totalMatched: number;
    truncated: boolean;
  } | null>(null);

  async function loadStats(targetDate: string) {
    setLoadingStats(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/cleanup?beforeDate=${encodeURIComponent(targetDate)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }
      setTotalTickets(data.totalTickets ?? 0);
      setOlderCount(data.olderCount ?? 0);
      setTotalLogs(data.totalLogs ?? 0);
      setOlderLogsCount(data.olderLogsCount ?? 0);
    } catch {
      setError({
        title: "Gagal Memeriksa Storage",
        reason: "Tidak dapat terhubung ke server.",
        action: "Coba muat ulang halaman.",
      });
    } finally {
      setLoadingStats(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/admin/cleanup?beforeDate=${encodeURIComponent(beforeDate)}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (!data.ok) {
          setError(data.error);
          return;
        }
        setError(null);
        setTotalTickets(data.totalTickets ?? 0);
        setOlderCount(data.olderCount ?? 0);
        setTotalLogs(data.totalLogs ?? 0);
        setOlderLogsCount(data.olderLogsCount ?? 0);
      })
      .catch(() => {
        if (!cancelled) {
          setError({
            title: "Gagal Memeriksa Storage",
            reason: "Tidak dapat terhubung ke server.",
            action: "Coba muat ulang halaman.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStats(false);
      });

    return () => {
      cancelled = true;
    };
  }, [beforeDate]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/export")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || !data.ok) return;
        setExportBranches(data.branches ?? []);
        setExportPics(data.pics ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCleanup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setDeleting(true);

    try {
      const res = await fetch("/api/admin/cleanup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ beforeDate, confirmText }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      const deletedTickets = Number(data.deletedCount ?? 0);
      const deletedLogs = Number(data.deletedLogsCount ?? 0);
      setSuccessMsg(
        `Berhasil membersihkan ${deletedTickets.toLocaleString("id-ID")} baris tiket & ${deletedLogs.toLocaleString("id-ID")} log TemPad lama sebelum ${beforeDate}.`
      );
      setConfirmText("");
      void loadStats(beforeDate);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menghapus data lama.",
        action: "Periksa internet Anda lalu coba lagi.",
      });
    } finally {
      setDeleting(false);
    }
  }

  async function fetchExportDataset(): Promise<MonitoringTicket[] | null> {
    setError(null);
    setSuccessMsg(null);
    setLoadingExport(true);
    try {
      const res = await fetch("/api/admin/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateFrom,
          dateTo,
          mode: exportMode,
          cabang: exportCabang,
          pic: exportPic,
          tipe: exportTipe,
          status: exportStatus,
          sampaiTujuanMode,
          search: exportSearch,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return null;
      }
      const rows = (data.rows ?? []) as MonitoringTicket[];
      setExportRows(rows);
      setExportMeta({
        rawFetched: data.rawFetched ?? rows.length,
        totalMatched: data.totalMatched ?? rows.length,
        truncated: Boolean(data.truncated),
      });
      return rows;
    } catch {
      setError({
        title: "Gagal Menarik Data Export",
        reason: "Tidak dapat terhubung ke server.",
        action: "Periksa koneksi lalu coba lagi.",
      });
      return null;
    } finally {
      setLoadingExport(false);
    }
  }

  const activeColumns = useMemo(() => {
    const colMap = new Map(EXPORT_COLUMNS.map((c) => [c.key, c]));
    return selectedColumns
      .map((k) => colMap.get(k))
      .filter((c): c is ExportColumnDef => Boolean(c));
  }, [selectedColumns]);

  function toggleColumnKey(key: string) {
    setSelectedColumns((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key]
    );
  }

  function applyColumnPreset(preset: "all" | "ringkas" | "audit") {
    if (preset === "all") {
      setSelectedColumns(EXPORT_COLUMNS.map((c) => c.key));
    } else if (preset === "ringkas") {
      setSelectedColumns(
        EXPORT_COLUMNS.filter((c) => RINGKAS_COLUMN_KEYS.has(c.key)).map(
          (c) => c.key
        )
      );
    } else {
      setSelectedColumns(
        EXPORT_COLUMNS.filter((c) => KENDALA_AUDIT_KEYS.has(c.key)).map(
          (c) => c.key
        )
      );
    }
  }

  function buildExportRecords(rows: MonitoringTicket[]) {
    return rows.map((row) => {
      const record: Record<string, string | number | boolean> = {};
      for (const col of activeColumns) {
        record[col.label] = col.getValue(row);
      }
      return record;
    });
  }

  function getExportFilename(ext: string): string {
    const rangeTag =
      dateFrom && dateTo
        ? `${dateFrom}_sd_${dateTo}`
        : dateFrom || dateTo || "semua";
    const cabTag = exportCabang !== "ALL" ? `_${exportCabang.replace(/\s+/g, "-")}` : "";
    return `SistemSAPA_${exportMode === "unique" ? "Unik" : "Mentah"}${cabTag}_${rangeTag}.${ext}`;
  }

  async function handleExportFile(
    format: "xlsx" | "ods" | "csv" | "json" | "html" | "print"
  ) {
    const rows = exportRows ?? (await fetchExportDataset());
    if (!rows || rows.length === 0) {
      if (rows && rows.length === 0) {
        setError({
          title: "Data Kosong",
          reason: "Tidak ada baris data yang cocok dengan filter yang Anda pilih.",
          action: "Longgarkan rentang tanggal atau ubah filter cabang/status.",
        });
      }
      return;
    }

    const records = buildExportRecords(rows);
    const filename = getExportFilename(format === "print" ? "html" : format);

    if (format === "xlsx" || format === "ods") {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(records);

      // Hitung lebar kolom otomatis agar rapi dibuka di Excel
      ws["!cols"] = activeColumns.map((col) => {
        let maxLen = col.label.length;
        for (let i = 0; i < Math.min(rows.length, 250); i += 1) {
          const val = String(col.getValue(rows[i]) ?? "");
          if (val.length > maxLen) maxLen = val.length;
        }
        return { wch: Math.min(48, Math.max(10, maxLen + 2)) };
      });
      XLSX.utils.book_append_sheet(wb, ws, "Data SAPA");

      const infoSheet = XLSX.utils.json_to_sheet([
        { Keterangan: "Tanggal Export", Nilai: getTodayDateWIB() },
        { Keterangan: "Mode Penarikan", Nilai: exportMode === "unique" ? "Unik per Shipment (Tarikan Terbaru)" : "Semua Baris Mentah" },
        { Keterangan: "Rentang Tanggal", Nilai: `${dateFrom || "Awal"} s/d ${dateTo || "Terbaru"}` },
        { Keterangan: "Cabang", Nilai: exportCabang },
        { Keterangan: "PIC", Nilai: exportPic },
        { Keterangan: "Tipe", Nilai: exportTipe },
        { Keterangan: "Status Penanganan", Nilai: exportStatus },
        { Keterangan: "Filter Sampai Tujuan", Nilai: sampaiTujuanMode },
        { Keterangan: "Total Baris Diekspor", Nilai: rows.length },
      ]);
      infoSheet["!cols"] = [{ wch: 24 }, { wch: 45 }];
      XLSX.utils.book_append_sheet(wb, infoSheet, "Info Filter");

      XLSX.writeFile(wb, filename, {
        bookType: format,
      });
      setSuccessMsg(`Berhasil export ${rows.length.toLocaleString("id-ID")} baris ke ${filename}.`);
      return;
    }

    if (format === "csv") {
      const ws = XLSX.utils.json_to_sheet(records);
      const csvText = XLSX.utils.sheet_to_csv(ws, { FS: ",", RS: "\r\n" });
      const blob = new Blob(["\uFEFF" + csvText], {
        type: "text/csv;charset=utf-8;",
      });
      downloadBlob(blob, filename);
      setSuccessMsg(`Berhasil export ${rows.length.toLocaleString("id-ID")} baris ke ${filename}.`);
      return;
    }

    if (format === "json") {
      const payload = {
        exported_at: new Date().toISOString(),
        filter: {
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          mode: exportMode,
          cabang: exportCabang,
          pic: exportPic,
          tipe: exportTipe,
          status: exportStatus,
          sampaiTujuanMode,
          search: exportSearch || null,
        },
        total_rows: rows.length,
        data: records,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8;",
      });
      downloadBlob(blob, filename);
      setSuccessMsg(`Berhasil export ${rows.length.toLocaleString("id-ID")} baris ke ${filename}.`);
      return;
    }

    // HTML / Print-to-PDF
    const headerCells = activeColumns
      .map((c) => `<th>${escapeHtml(c.label)}</th>`)
      .join("");
    const bodyRows = rows
      .slice(0, 5000)
      .map(
        (r) =>
          `<tr>${activeColumns
            .map((c) => `<td>${escapeHtml(c.getValue(r))}</td>`)
            .join("")}</tr>`
      )
      .join("");

    const truncatedNotice =
      rows.length > 5000
        ? `<p style="color:#b91c1c;font-weight:bold;">Menampilkan 5.000 baris pertama dari ${rows.length.toLocaleString("id-ID")} baris untuk menjaga kestabilan cetak browser. Gunakan Excel (.xlsx) atau CSV untuk seluruh data.</p>`
        : "";

    const htmlDoc = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Laporan Export SistemSAPA</title>
  <style>
    body { font-family: Arial, sans-serif; font-size: 11px; color: #18181b; margin: 16px; }
    h1 { font-size: 16px; margin: 0 0 4px; color: #00529B; }
    .meta { font-size: 11px; color: #52525b; margin-bottom: 12px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #d4d4d8; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { background: #18181b; color: #ffffff; font-size: 10px; white-space: nowrap; }
    tr:nth-child(even) td { background: #fafafa; }
    @media print { @page { size: landscape; margin: 8mm; } }
  </style>
</head>
<body>
  <h1>Laporan Data Monitoring SistemSAPA</h1>
  <div class="meta">
    Rentang: <strong>${escapeHtml(dateFrom || "Awal")} s/d ${escapeHtml(dateTo || "Terbaru")}</strong> |
    Mode: <strong>${exportMode === "unique" ? "Unik per Shipment" : "Semua Tarikan Jam"}</strong> |
    Cabang: <strong>${escapeHtml(exportCabang)}</strong> |
    PIC: <strong>${escapeHtml(exportPic)}</strong> |
    Total: <strong>${rows.length.toLocaleString("id-ID")} baris</strong>
  </div>
  ${truncatedNotice}
  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

    if (format === "html") {
      const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8;" });
      downloadBlob(blob, filename);
      setSuccessMsg(`Berhasil export ${rows.length.toLocaleString("id-ID")} baris ke ${filename}.`);
      return;
    }

    const printWindow = window.open("", "_blank", "noopener,noreferrer");
    if (printWindow) {
      printWindow.document.open();
      printWindow.document.write(htmlDoc);
      printWindow.document.close();
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 300);
    } else {
      setError({
        title: "Popup Cetak Diblokir",
        reason: "Browser memblokir jendela cetak PDF baru.",
        action: "Izinkan popup untuk situs ini atau download versi HTML/Excel.",
      });
    }
  }

  return (
    <div className="space-y-5">
      {/* Bagian 0: Ringkasan Simpel Analytics & Laporan + Akses ke /analytics */}
      <AnalyticsSimpleSummary />

      {/* Bagian 0B: Pusat Data Google Drive (`Pusat_Data_Monitoring`) & Saklar Auto-Purge */}
      <DriveArchivePanel />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-xs font-bold text-zinc-600">
          Manajemen Storage &amp; Export Data Lengkap
        </span>
        <InfoPopup content={HELP_CONTENT.adminCleanup} buttonLabel="Info" />
      </div>

      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      {successMsg ? <AlertBanner variant="success" title={successMsg} /> : null}

      {/* Bagian 1: Export Data Rinci Multi-Format */}
      <Card>
        <CardHeader className="py-2.5">
          <CardTitle className="flex items-center gap-1.5 text-xs uppercase">
            <Download className="h-3.5 w-3.5 text-[#00529B]" />
            Export Data Rinci &amp; Multi-Format
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          {/* Preset Rentang Tanggal */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-zinc-500">
              Rentang Cepat:
            </span>
            {[
              { label: "Hari Ini", from: today, to: today },
              { label: "7 Hari", from: getDateDaysAgo(6), to: today },
              { label: "30 Hari", from: getDateDaysAgo(29), to: today },
              { label: "Semua Tanggal", from: "", to: "" },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setDateFrom(p.from);
                  setDateTo(p.to);
                  setExportRows(null);
                  setExportMeta(null);
                }}
                className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  dateFrom === p.from && dateTo === p.to
                    ? "border-zinc-900 bg-[#FFD100] text-zinc-900"
                    : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Grid Filter Rinci */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-[11px] font-bold text-zinc-700">
              <span>Dari Tanggal</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setExportRows(null);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-semibold"
              />
            </label>

            <label className="space-y-1 text-[11px] font-bold text-zinc-700">
              <span>Sampai Tanggal</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setExportRows(null);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-semibold"
              />
            </label>

            <label className="space-y-1 text-[11px] font-bold text-zinc-700">
              <span>Mode Penarikan</span>
              <select
                value={exportMode}
                onChange={(e) => {
                  setExportMode(e.target.value as "unique" | "raw");
                  setExportRows(null);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-semibold"
              >
                <option value="unique">Unik per Shipment (+ Riwayat Jam)</option>
                <option value="raw">Semua Baris Mentah (Tiap Tarikan)</option>
              </select>
            </label>

            <label className="space-y-1 text-[11px] font-bold text-zinc-700">
              <span>Tipe Layanan</span>
              <select
                value={exportTipe}
                onChange={(e) => {
                  setExportTipe(e.target.value as "ALL" | "DS" | "REG");
                  setExportRows(null);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-semibold"
              >
                <option value="ALL">Semua Tipe (DS + REG)</option>
                <option value="DS">DS Saja</option>
                <option value="REG">REG Saja</option>
              </select>
            </label>

            <label className="space-y-1 text-[11px] font-bold text-zinc-700">
              <span>Cabang</span>
              <select
                value={exportCabang}
                onChange={(e) => {
                  setExportCabang(e.target.value);
                  setExportRows(null);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-semibold"
              >
                <option value="ALL">Semua Cabang</option>
                {exportBranches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[11px] font-bold text-zinc-700">
              <span>PIC SAPA</span>
              <select
                value={exportPic}
                onChange={(e) => {
                  setExportPic(e.target.value);
                  setExportRows(null);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-semibold"
              >
                <option value="ALL">Semua PIC</option>
                {exportPics.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[11px] font-bold text-zinc-700">
              <span>Status Penanganan</span>
              <select
                value={exportStatus}
                onChange={(e) => {
                  setExportStatus(e.target.value);
                  setExportRows(null);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-semibold"
              >
                <option value="ALL">Semua Status</option>
                <option value="UNFINISHED">Belum Selesai Saja</option>
                <option value="Belum">Belum</option>
                <option value="Proses">Proses</option>
                <option value="Eskalasi Pusat Bantuan">Eskalasi Pusat Bantuan</option>
                <option value="Menunggu">Menunggu</option>
                <option value="Selesai">Selesai</option>
              </select>
            </label>

            <label className="space-y-1 text-[11px] font-bold text-zinc-700">
              <span>Status &ldquo;Sampai Tujuan&rdquo;</span>
              <select
                value={sampaiTujuanMode}
                onChange={(e) => {
                  setSampaiTujuanMode(e.target.value as "all" | "only" | "exclude");
                  setExportRows(null);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-semibold"
              >
                <option value="all">Sertakan Semua Data</option>
                <option value="exclude">Kecualikan &ldquo;Sampai Tujuan&rdquo;</option>
                <option value="only">Hanya &ldquo;Sampai Tujuan&rdquo;</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={exportSearch}
              onChange={(e) => {
                setExportSearch(e.target.value);
                setExportRows(null);
              }}
              placeholder="Filter kata kunci (Shipment, Kode Toko, AC, AM, Konsumen, Kendala)..."
              className="h-8 min-w-[240px] flex-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-semibold"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowColumnPicker((v) => !v)}
              className="h-8"
            >
              <Filter className="h-3.5 w-3.5" />
              Pilih Kolom ({activeColumns.length}/{EXPORT_COLUMNS.length})
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={loadingExport}
              onClick={() => void fetchExportDataset()}
              className="h-8"
            >
              {loadingExport ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Database className="h-3.5 w-3.5" />
              )}
              Tarik &amp; Preview Data
            </Button>
          </div>

          {/* Pemilih Kolom Rinci */}
          {showColumnPicker ? (
            <div className="space-y-2 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-zinc-900">
                  Pilih Kolom Export
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyColumnPreset("all")}
                    className="rounded border border-zinc-900 bg-white px-2 py-0.5 text-[11px] font-bold hover:bg-[#FFD100] cursor-pointer"
                  >
                    Semua Kolom
                  </button>
                  <button
                    type="button"
                    onClick={() => applyColumnPreset("ringkas")}
                    className="rounded border border-zinc-900 bg-white px-2 py-0.5 text-[11px] font-bold hover:bg-[#FFD100] cursor-pointer"
                  >
                    Ringkas Monitoring
                  </button>
                  <button
                    type="button"
                    onClick={() => applyColumnPreset("audit")}
                    className="rounded border border-zinc-900 bg-white px-2 py-0.5 text-[11px] font-bold hover:bg-[#FFD100] cursor-pointer"
                  >
                    Audit Kendala AC/Toko
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                {EXPORT_COLUMNS.map((col) => {
                  const checked = selectedColumns.includes(col.key);
                  return (
                    <button
                      key={col.key}
                      type="button"
                      onClick={() => toggleColumnKey(col.key)}
                      className="inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                    >
                      {checked ? (
                        <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[#00529B]" />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      )}
                      <span className="truncate">{col.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Hasil Preview & Tombol Download Berbagai Format */}
          {exportMeta ? (
            <div className="space-y-2 rounded-xl border-2 border-zinc-900 bg-emerald-50/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-zinc-900">
                <span>
                  Data siap export:{" "}
                  <strong className="text-[#00529B]">
                    {exportMeta.totalMatched.toLocaleString("id-ID")} baris
                  </strong>{" "}
                  ({activeColumns.length} kolom)
                  {exportMeta.truncated
                    ? " — dibatasi 25.000 baris mentah pertama, persempit tanggal bila butuh detail lebih banyak"
                    : ""}
                </span>
              </div>

              {exportRows && exportRows.length > 0 ? (
                <div className="max-h-48 overflow-auto rounded-lg border border-zinc-300 bg-white">
                  <table className="min-w-full divide-y divide-zinc-200 text-left text-[11px]">
                    <thead className="bg-zinc-900 font-bold text-white">
                      <tr>
                        {activeColumns.slice(0, 10).map((col) => (
                          <th key={col.key} className="whitespace-nowrap px-2 py-1.5">
                            {col.label}
                          </th>
                        ))}
                        {activeColumns.length > 10 ? (
                          <th className="whitespace-nowrap px-2 py-1.5">
                            +{activeColumns.length - 10} kolom
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {exportRows.slice(0, 5).map((r) => (
                        <tr key={`${r.id}-${r.shipment}`}>
                          {activeColumns.slice(0, 10).map((col) => (
                            <td
                              key={col.key}
                              className="max-w-[160px] truncate whitespace-nowrap px-2 py-1 font-medium text-zinc-700"
                            >
                              {String(col.getValue(r) ?? "") || "-"}
                            </td>
                          ))}
                          {activeColumns.length > 10 ? (
                            <td className="px-2 py-1 text-zinc-400">...</td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              disabled={loadingExport}
              onClick={() => void handleExportFile("xlsx")}
              className="bg-[#107C41] text-white hover:bg-[#0B5A30]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel (.xlsx)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loadingExport}
              onClick={() => void handleExportFile("ods")}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#00529B]" />
              Libre / Calc (.ods)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loadingExport}
              onClick={() => void handleExportFile("csv")}
            >
              <FileText className="h-3.5 w-3.5 text-emerald-700" />
              CSV (.csv)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loadingExport}
              onClick={() => void handleExportFile("json")}
            >
              <FileText className="h-3.5 w-3.5 text-amber-700" />
              JSON (.json)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loadingExport}
              onClick={() => void handleExportFile("html")}
            >
              <Download className="h-3.5 w-3.5 text-zinc-700" />
              Laporan HTML
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loadingExport}
              onClick={() => void handleExportFile("print")}
            >
              <Printer className="h-3.5 w-3.5 text-[#E31E24]" />
              Cetak / Save PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Bagian 2: Ringkasan Storage & Hapus Data Lama */}
      <Card>
        <CardHeader className="py-2.5">
          <CardTitle className="flex items-center gap-1.5 text-xs uppercase">
            <Database className="h-3.5 w-3.5 text-[#00529B]" />
            Ringkasan Storage &amp; Pembersihan Data Lama
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border-2 border-zinc-900 bg-white p-4">
              <p className="text-xs font-bold text-zinc-500">Total Tiket di Database</p>
              <p className="mt-1 text-2xl font-black text-zinc-900">
                {loadingStats
                  ? "..."
                  : (totalTickets ?? 0).toLocaleString("id-ID")}{" "}
                <span className="text-sm font-bold text-zinc-500">baris</span>
              </p>
            </div>

            <div className="rounded-xl border-2 border-zinc-900 bg-[#FFD100]/60 p-4">
              <p className="text-xs font-bold text-zinc-800">
                Tiket Sebelum {beforeDate}
              </p>
              <p className="mt-1 text-2xl font-black text-zinc-900">
                {loadingStats
                  ? "..."
                  : (olderCount ?? 0).toLocaleString("id-ID")}{" "}
                <span className="text-sm font-bold text-zinc-700">baris</span>
              </p>
            </div>

            <div className="rounded-xl border-2 border-zinc-900 bg-white p-4">
              <p className="text-xs font-bold text-zinc-500">Total Log TemPad</p>
              <p className="mt-1 text-2xl font-black text-zinc-900">
                {loadingStats
                  ? "..."
                  : (totalLogs ?? 0).toLocaleString("id-ID")}{" "}
                <span className="text-sm font-bold text-zinc-500">log</span>
              </p>
            </div>

            <div className="rounded-xl border-2 border-zinc-900 bg-[#DBEAFE]/70 p-4">
              <p className="text-xs font-bold text-zinc-800">
                Log TemPad Sebelum {beforeDate}
              </p>
              <p className="mt-1 text-2xl font-black text-zinc-900">
                {loadingStats
                  ? "..."
                  : (olderLogsCount ?? 0).toLocaleString("id-ID")}{" "}
                <span className="text-sm font-bold text-zinc-700">log</span>
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCleanup}
            className="space-y-2.5 rounded-lg border-2 border-zinc-900 bg-[#FFE4E6] p-3"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-900">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#E31E24]" />
              <span>Data terhapus permanen. Disarankan export dulu sebelum menghapus.</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="date"
                value={beforeDate}
                onChange={(e) => {
                  setLoadingStats(true);
                  setBeforeDate(e.target.value);
                }}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
              />

              <input
                type="text"
                placeholder="Ketik HAPUS"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className="h-8 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 font-mono text-xs font-bold"
              />

              <Button
                type="submit"
                variant="danger"
                size="sm"
                disabled={
                  deleting ||
                  confirmText !== "HAPUS" ||
                  ((olderCount ?? 0) === 0 && (olderLogsCount ?? 0) === 0)
                }
                className="h-8 w-full"
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Hapus Data Lama
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
