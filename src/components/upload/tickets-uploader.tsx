"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Info,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  UploadCloud,
  X,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import { UploadRecap7dPanel } from "@/components/upload/upload-recap-7d-panel";
import { clearDeviceCacheByPrefix } from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";
import { HELP_CONTENT } from "@/lib/help-content";
import {
  parseTicketsFile,
  type TicketParseResult,
} from "@/lib/upload/csv-excel-parser";
import {
  formatTanggalIndo,
  getCurrentHourWIB,
  getTodayDateWIB,
} from "@/lib/utils";
import type { TodayUploadSchedule } from "@/types/database";

const QUICK_HOURS = [
  "07.00",
  "09.00",
  "11.00",
  "13.00",
  "15.00",
  "17.00",
  "19.00",
  "21.00",
];

const BATCH_SIZE = 800;

interface TicketsUploaderProps {
  cabangPicMap: Record<string, string>;
  masterTokoCount: number;
  todaySchedule?: TodayUploadSchedule | null;
  currentUserName?: string;
}

interface UploadSummary {
  totalRawRows: number;
  uniqueRowsSent: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  carriedForwardCount: number;
  duplicateInFile: number;
  skippedEmptyShipment: number;
  mappedPicCount: number;
  enrichedContactsCount: number;
  dsCount: number;
  regCount: number;
  tanggal: string;
  jam: string;
}

function getSummaryMeta(summary: UploadSummary) {
  const { insertedCount, updatedCount, unchangedCount, jam, tanggal } = summary;
  const formattedDate = formatTanggalIndo(tanggal);

  // Kondisi 1: Semua baris gagal ditambah karena sudah ada & sama persis di jam ini
  if (insertedCount === 0 && updatedCount === 0 && unchangedCount > 0) {
    return {
      mode: "all-duplicate" as const,
      cardClass: "bg-[#FFE4E6]",
      titleClass: "text-[#9F1239]",
      title: `Tidak Ada Data Baru — Semua (${unchangedCount.toLocaleString("id-ID")}) Sudah Ada di Jam ${jam} WIB`,
      whyText: `Semua ${unchangedCount.toLocaleString("id-ID")} pesanan pada file ini sudah pernah di-upload untuk tanggal ${formattedDate} jam ${jam} WIB dan isinya sama persis. Sistem otomatis menolak menambah data kembar agar antrean tidak dobel.`,
      solutions: [
        `Jika ini file tarikan jam terbaru (bukan jam ${jam} WIB), klik "Ubah Jam & Upload Ulang" di bawah lalu pilih jam baru.`,
        `Jika Anda tidak sengaja meng-upload file yang sama dua kali, data Anda sudah aman dan tidak perlu upload ulang.`,
      ],
    };
  }

  // Kondisi 2: Tidak ada data baru, sebagian diperbarui & sebagian sama persis
  if (insertedCount === 0 && updatedCount > 0) {
    return {
      mode: "update-only" as const,
      cardClass: "bg-[#FEF3C7]",
      titleClass: "text-amber-950",
      title: `Data Jam ${jam} WIB Sudah Ada — ${updatedCount.toLocaleString("id-ID")} Diperbarui, ${unchangedCount.toLocaleString("id-ID")} Sama`,
      whyText: `Semua nomor shipment di file ini sudah terdaftar pada ${formattedDate} jam ${jam} WIB (0 data baru). Sebanyak ${updatedCount.toLocaleString("id-ID")} baris diperbarui karena ada perubahan SLA / status dari Pusat atau kelengkapan kontak, sedangkan ${unchangedCount.toLocaleString("id-ID")} baris sama persis sehingga dilewati.`,
      solutions: [
        "Catatan dan status penanganan yang sudah diisi PIC pada tiket yang diperbarui tetap aman (tidak tertimpa).",
        `Jika maksud Anda ingin membuat sesi jam baru yang terpisah dari ${jam} WIB, klik "Ubah Jam & Upload Ulang" lalu pilih jam berbeda.`,
      ],
    };
  }

  // Kondisi 3: Campuran (ada yang baru, plus ada yang diperbarui / sudah ada / duplikat file / baris kosong)
  if (
    updatedCount > 0 ||
    unchangedCount > 0 ||
    summary.duplicateInFile > 0 ||
    summary.skippedEmptyShipment > 0
  ) {
    return {
      mode: "mixed" as const,
      cardClass: "bg-[#DBEAFE]",
      titleClass: "text-[#003B73]",
      title: `Upload Diproses (${jam} WIB) — ${insertedCount.toLocaleString("id-ID")} Baru, ${updatedCount.toLocaleString("id-ID")} Update, ${unchangedCount.toLocaleString("id-ID")} Sudah Ada`,
      whyText: `Sebanyak ${insertedCount.toLocaleString("id-ID")} pesanan baru berhasil masuk untuk ${formattedDate} jam ${jam} WIB.${updatedCount > 0 ? ` ${updatedCount.toLocaleString("id-ID")} pesanan yang sudah ada diperbarui data Pusat/kontaknya (catatan PIC aman).` : ""}${unchangedCount > 0 ? ` ${unchangedCount.toLocaleString("id-ID")} pesanan dilewati karena sudah ada di jam ini dengan isi yang sama persis.` : ""}`,
      solutions: [
        ...(summary.duplicateInFile > 0
          ? [
              `Di dalam file ditemukan ${summary.duplicateInFile.toLocaleString("id-ID")} baris dengan nomor shipment kembar — otomatis digabung menjadi 1 agar tidak dobel.`,
            ]
          : []),
        ...(summary.skippedEmptyShipment > 0
          ? [
              `Ada ${summary.skippedEmptyShipment.toLocaleString("id-ID")} baris dilewati karena tidak memiliki nomor shipment (baris kosong/header tambahan).`,
            ]
          : []),
        `Jika semua data seharusnya masuk sebagai tarikan jam lain, ubah jam terlebih dahulu lewat tombol "Ubah Jam".`,
      ],
    };
  }

  // Kondisi 4: Semua data masuk bersih sebagai data baru
  return {
    mode: "all-new" as const,
    cardClass: "bg-[#D1FAE5]",
    titleClass: "text-emerald-950",
    title: `Berhasil Menambahkan ${insertedCount.toLocaleString("id-ID")} Data Baru (${jam} WIB)`,
    whyText: `Seluruh ${insertedCount.toLocaleString("id-ID")} pesanan unik pada file ini belum pernah ada di ${formattedDate} jam ${jam} WIB dan semuanya berhasil tersimpan.`,
    solutions: [
      "Klik 'Buka Monitoring' untuk langsung memantau antrean per AC, per Toko, maupun per Shipment.",
    ],
  };
}

export function TicketsUploader({
  cabangPicMap,
  masterTokoCount,
  todaySchedule = null,
  currentUserName = "",
}: TicketsUploaderProps) {
  const [todayDate] = useState<string>(() => getTodayDateWIB());
  const [autoJam, setAutoJam] = useState<string>(() => getCurrentHourWIB());
  const [useManualJam, setUseManualJam] = useState(false);
  const [manualJam, setManualJam] = useState<string>(() => getCurrentHourWIB());

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseResult, setParseResult] = useState<TicketParseResult | null>(null);
  const [error, setError] = useState<FriendlyError | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<{
    currentBatch: number;
    totalBatches: number;
    processedRows: number;
    totalRows: number;
  } | null>(null);
  const [summary, setSummary] = useState<UploadSummary | null>(null);
  const [recapRefreshToken, setRecapRefreshToken] = useState(0);

  const activeJam = useManualJam ? manualJam.trim() || autoJam : autoJam;

  const branchSummary = useMemo(() => {
    if (!parseResult) return { mapped: [], unmapped: [] };
    const mapped: Array<{ cabang: string; pic: string; count: number }> = [];
    const unmapped: Array<{ cabang: string; count: number }> = [];

    for (const item of parseResult.branchCounts) {
      const pic = cabangPicMap[item.cabang.toUpperCase()];
      if (pic) {
        mapped.push({ cabang: item.cabang, pic, count: item.count });
      } else {
        unmapped.push({ cabang: item.cabang, count: item.count });
      }
    }
    return { mapped, unmapped };
  }, [parseResult, cabangPicMap]);

  async function handleFileSelect(file: File | null) {
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["csv", "xlsx", "xls"].includes(ext)) {
      setError({
        title: "Format File Tidak Didukung",
        reason: `File "${file.name}" harus .csv, .xlsx, atau .xls.`,
        action: "Pilih file hasil export SAPA Pusat.",
      });
      return;
    }

    setSelectedFile(file);
    setAutoJam(getCurrentHourWIB());
    setError(null);
    setSummary(null);
    setParseResult(null);
    setIsParsing(true);

    const result = await parseTicketsFile(file);
    setIsParsing(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setParseResult(result);
  }

  function clearFile() {
    setSelectedFile(null);
    setParseResult(null);
    setError(null);
    setSummary(null);
    setProgress(null);
  }

  async function handleUpload() {
    if (!parseResult || parseResult.rows.length === 0) return;

    if (useManualJam && !manualJam.trim()) {
      setError({
        title: "Jam Manual Kosong",
        reason: "Isi jam update manual terlebih dahulu.",
        action: "Pilih jam atau matikan mode manual.",
      });
      return;
    }

    const uploadJam = useManualJam
      ? manualJam.trim() || getCurrentHourWIB()
      : getCurrentHourWIB();
    if (!useManualJam) {
      setAutoJam(uploadJam);
    }

    setIsUploading(true);
    setError(null);
    setSummary(null);

    const rows = parseResult.rows;
    const totalBatches = Math.ceil(rows.length / BATCH_SIZE);
    const uploadSessionId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `upl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    let totalInserted = 0;
    let totalUpdated = 0;
    let totalUnchanged = 0;
    let totalCarriedForward = 0;
    let totalBatchDup = 0;
    let totalMappedPic = 0;
    let totalEnrichedContacts = 0;
    let totalDs = 0;
    let totalReg = 0;
    let savedTanggal = todayDate;
    let savedJam = uploadJam;

    try {
      for (let i = 0; i < totalBatches; i++) {
        const start = i * BATCH_SIZE;
        const batch = rows.slice(start, start + BATCH_SIZE);
        const isLastBatch = i === totalBatches - 1;

        setProgress({
          currentBatch: i + 1,
          totalBatches,
          processedRows: Math.min(start + batch.length, rows.length),
          totalRows: rows.length,
        });

        const res = await fetch("/api/upload/tickets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jam: uploadJam,
            uploadSessionId,
            isLastBatch,
            rows: batch,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data.ok) {
          setError(
            data.error ?? {
              title: `Upload Terhenti (Bagian ${i + 1}/${totalBatches})`,
              reason: "Server gagal memproses batch.",
              action: "Klik Upload lagi (data aman).",
            }
          );
          setIsUploading(false);
          return;
        }

        totalInserted += Number(data.insertedCount ?? 0);
        totalUpdated += Number(data.updatedCount ?? 0);
        totalUnchanged += Number(data.unchangedCount ?? 0);
        totalCarriedForward += Number(data.carriedForwardCount ?? 0);
        totalBatchDup += Number(data.batchDuplicateCount ?? 0);
        totalMappedPic += Number(data.mappedPicCount ?? 0);
        totalEnrichedContacts += Number(data.enrichedContactsCount ?? 0);
        totalDs += Number(data.dsCount ?? 0);
        totalReg += Number(data.regCount ?? 0);
        if (data.tanggal) savedTanggal = data.tanggal;
        if (data.jam) savedJam = data.jam;
      }

      clearDeviceCacheByPrefix("mon:");
      clearDeviceCacheByPrefix("yest:");
      setSummary({
        totalRawRows: parseResult.totalRawRows,
        uniqueRowsSent: rows.length,
        insertedCount: totalInserted,
        updatedCount: totalUpdated,
        unchangedCount: totalUnchanged,
        carriedForwardCount: totalCarriedForward,
        duplicateInFile: parseResult.duplicateInFile + totalBatchDup,
        skippedEmptyShipment: parseResult.skippedEmptyShipment,
        mappedPicCount: totalMappedPic,
        enrichedContactsCount: totalEnrichedContacts,
        dsCount: totalDs,
        regCount: totalReg,
        tanggal: savedTanggal,
        jam: savedJam,
      });
      setRecapRefreshToken((n) => n + 1);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Internet terputus sebelum upload selesai.",
        action: "Klik Upload lagi setelah internet stabil.",
      });
    } finally {
      setIsUploading(false);
    }
  }

  const summaryMeta = summary ? getSummaryMeta(summary) : null;

  return (
    <div className="space-y-3.5">
      {todaySchedule && (todaySchedule.pagiPic || todaySchedule.siangPic) ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-zinc-900 bg-[#FFFDF5] px-3.5 py-2.5 shadow-[2px_2px_0px_#18181B]">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-zinc-800">
            <span className="rounded-md border border-zinc-900 bg-[#FFD100] px-2 py-0.5 text-[10px] font-black uppercase text-zinc-900">
              Piket Upload Hari Ini
            </span>
            <span>
              Shift Pagi (07:00–16:00):{" "}
              <strong
                className={
                  todaySchedule.pagiPic?.toUpperCase() ===
                  currentUserName.toUpperCase()
                    ? "text-[#00529B] underline"
                    : "text-zinc-900"
                }
              >
                {todaySchedule.pagiPic || "-"}
              </strong>
            </span>
            <span className="text-zinc-400">•</span>
            <span>
              Shift Siang (17:00–21:00):{" "}
              <strong
                className={
                  todaySchedule.siangPic?.toUpperCase() ===
                  currentUserName.toUpperCase()
                    ? "text-[#00529B] underline"
                    : "text-zinc-900"
                }
              >
                {todaySchedule.siangPic || "-"}
              </strong>
            </span>
          </div>
          <span className="text-[11px] font-extrabold text-emerald-800">
            Setiap upload otomatis tercatat di Audit Jadwal PIC
          </span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={masterTokoCount > 0 ? "success" : "warning"}>
            {masterTokoCount.toLocaleString("id-ID")} Kontak Toko
          </Badge>
          <Badge variant="neutral">
            <Calendar className="h-3 w-3" />
            {formatTanggalIndo(todayDate)}
          </Badge>
          <Badge variant="info">
            <Clock className="h-3 w-3" />
            {activeJam} WIB
          </Badge>
          <button
            type="button"
            disabled={isUploading}
            onClick={() => setUseManualJam((prev) => !prev)}
            className="inline-flex h-6 items-center gap-1 rounded-md border-2 border-zinc-900 bg-white px-2 text-[10px] font-extrabold text-zinc-900 hover:bg-[#FFD100] cursor-pointer"
          >
            <SlidersHorizontal className="h-3 w-3" />
            {useManualJam ? "Pakai Jam Otomatis" : "Ubah Jam"}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              document
                .getElementById("rekap-upload-7d")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            className="inline-flex h-7 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFF8D6] px-2.5 text-[11px] font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFD100] cursor-pointer"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#00529B]" />
            <span>Rekap Update Hari Ini &amp; 7 Hari</span>
          </button>
          <InfoPopup content={HELP_CONTENT.uploadTickets} buttonLabel="Info" />
        </div>
      </div>

      {useManualJam ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] p-3 shadow-[2px_2px_0px_#18181B]">
          <div className="space-y-1">
            <p className="text-[11px] font-black text-zinc-900">
              Pilih Jam Tarikan Manual (WIB):
            </p>
            <div className="flex flex-wrap gap-1">
              {QUICK_HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  disabled={isUploading}
                  onClick={() => setManualJam(h)}
                  className={`rounded-md border-2 border-zinc-900 px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                    manualJam === h
                      ? "bg-[#00529B] text-white"
                      : "bg-white text-zinc-900 hover:bg-zinc-100"
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            value={manualJam}
            onChange={(e) => setManualJam(e.target.value)}
            disabled={isUploading}
            placeholder="09.00"
            className="h-8 w-20 rounded-md border-2 border-zinc-900 bg-white px-2 text-center font-mono text-xs font-bold"
          />
        </div>
      ) : null}

      {masterTokoCount === 0 ? (
        <AlertBanner
          variant="warning"
          title="Master Kontak AC & AM Kosong (0 Toko)"
          actionHint="Upload file Kontak AC & AM di tab sebelah agar nomor HP AC/AM otomatis terisi."
        />
      ) : null}

      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      {summary && summaryMeta ? (
        <Card className={summaryMeta.cardClass}>
          <CardHeader className="pb-2">
            <CardTitle className={`flex items-start gap-2 ${summaryMeta.titleClass}`}>
              {summaryMeta.mode === "all-duplicate" ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E31E24]" />
              ) : summaryMeta.mode === "update-only" ? (
                <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
              ) : summaryMeta.mode === "mixed" ? (
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#00529B]" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800" />
              )}
              <span>{summaryMeta.title}</span>
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3">
            {/* Grid Rincian Angka Jelas */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-zinc-500">
                  Total Baris File
                </span>
                <p className="text-lg font-black text-zinc-900">
                  {summary.totalRawRows.toLocaleString("id-ID")}
                </p>
                <span className="text-[10px] font-semibold text-zinc-500">
                  Data unik: {summary.uniqueRowsSent.toLocaleString("id-ID")}
                </span>
              </div>

              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-emerald-700">
                  Baru Masuk
                </span>
                <p className="text-lg font-black text-emerald-800">
                  {summary.insertedCount.toLocaleString("id-ID")}
                </p>
                <span className="text-[10px] font-semibold text-zinc-500">
                  Ditambah ke sistem
                </span>
              </div>

              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-[#00529B]">
                  Diperbarui
                </span>
                <p className="text-lg font-black text-[#00529B]">
                  {summary.updatedCount.toLocaleString("id-ID")}
                </p>
                <span className="text-[10px] font-semibold text-zinc-500">
                  SLA / info berubah
                </span>
              </div>

              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-[#E31E24]">
                  Sudah Ada (Sama)
                </span>
                <p className="text-lg font-black text-[#E31E24]">
                  {summary.unchangedCount.toLocaleString("id-ID")}
                </p>
                <span className="text-[10px] font-semibold text-zinc-500">
                  Dilewati di jam {summary.jam}
                </span>
              </div>

              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-amber-800">
                  Kembar di File
                </span>
                <p className="text-lg font-black text-amber-900">
                  {summary.duplicateInFile.toLocaleString("id-ID")}
                </p>
                <span className="text-[10px] font-semibold text-zinc-500">
                  Digabung otomatis
                </span>
              </div>

              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-zinc-500">
                  Tidak Valid / Kosong
                </span>
                <p className="text-lg font-black text-zinc-700">
                  {summary.skippedEmptyShipment.toLocaleString("id-ID")}
                </p>
                <span className="text-[10px] font-semibold text-zinc-500">
                  Tanpa no. shipment
                </span>
              </div>
            </div>

            {/* Ringkasan Tipe & Pemetaan */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-zinc-800">
              <Badge variant="info">
                DS: {summary.dsCount.toLocaleString("id-ID")}
              </Badge>
              <Badge variant="neutral">
                REG: {summary.regCount.toLocaleString("id-ID")}
              </Badge>
              <Badge variant="success">
                Punya PIC: {summary.mappedPicCount.toLocaleString("id-ID")}
              </Badge>
              <Badge variant="neutral">
                Punya Kontak AC/AM:{" "}
                {summary.enrichedContactsCount.toLocaleString("id-ID")}
              </Badge>
              {summary.carriedForwardCount > 0 ? (
                <Badge variant="success">
                  Status Terdahulu Terbawa:{" "}
                  {summary.carriedForwardCount.toLocaleString("id-ID")}
                </Badge>
              ) : null}
            </div>

            {/* Penjelasan Kenapa & Solusi Untuk Orang Awam */}
            <div className="space-y-1.5 rounded-xl border-2 border-zinc-900 bg-white p-3 text-xs text-zinc-800">
              <p className="font-black text-zinc-900">
                Penjelasan Hasil Upload:
              </p>
              <p className="leading-relaxed text-zinc-700">
                {summaryMeta.whyText}
              </p>
              {summaryMeta.solutions.length > 0 ? (
                <div className="pt-1">
                  <p className="font-black text-zinc-900">Solusi / Langkah Berikutnya:</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-zinc-700">
                    {summaryMeta.solutions.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              {summaryMeta.mode === "all-duplicate" ||
              summaryMeta.mode === "update-only" ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setSummary(null);
                    setUseManualJam(true);
                  }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Ubah Jam &amp; Upload Ulang
                </Button>
              ) : null}
              <Link href="/monitoring/" prefetch={false}>
                <Button
                  size="sm"
                  variant={
                    summaryMeta.mode === "all-duplicate" ? "outline" : "primary"
                  }
                >
                  Buka Monitoring
                </Button>
              </Link>
              <Button variant="outline" size="sm" onClick={clearFile}>
                Ganti / Upload File Lain
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Pilih File */}
      <Card>
        <CardContent className="p-3.5">
          {!selectedFile ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleFileSelect(e.dataTransfer.files?.[0] ?? null);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-900 px-6 py-10 text-center transition-colors ${
                isDragging ? "bg-[#FFD100]/40" : "bg-[#FFFDF5] hover:bg-[#FFF8D6]"
              }`}
            >
              <UploadCloud className="h-10 w-10 text-[#00529B]" />
              <p className="mt-3 text-sm font-extrabold text-zinc-900">
                Seret file ke sini, atau klik untuk memilih file CSV / Excel (.xlsx) Pusat
              </p>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  void handleFileSelect(e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
            </label>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-zinc-900 bg-[#FFFDF5] p-2.5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
                <div>
                  <p className="text-xs font-extrabold text-zinc-900">
                    {selectedFile.name}
                  </p>
                  <p className="text-[10px] font-bold text-zinc-500">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>
              </div>
              {!isUploading ? (
                <Button variant="outline" size="sm" onClick={clearFile}>
                  <X className="h-3.5 w-3.5" />
                  Ganti
                </Button>
              ) : null}
            </div>
          )}

          {isParsing ? (
            <div className="mt-2.5 flex items-center gap-1.5 text-xs font-bold text-[#00529B]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Membaca file...
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Preview */}
      {parseResult ? (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Preview Data</CardTitle>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="info">
                  {parseResult.dsCount.toLocaleString("id-ID")} DS
                </Badge>
                <Badge variant="neutral">
                  {parseResult.regCount.toLocaleString("id-ID")} REG
                </Badge>
                <Badge variant="success">
                  {parseResult.rows.length.toLocaleString("id-ID")} Siap Upload
                </Badge>
                {parseResult.duplicateInFile > 0 ? (
                  <Badge variant="warning">
                    {parseResult.duplicateInFile.toLocaleString("id-ID")} Kembar di File
                  </Badge>
                ) : null}
                {parseResult.skippedEmptyShipment > 0 ? (
                  <Badge variant="danger">
                    {parseResult.skippedEmptyShipment.toLocaleString("id-ID")} Tanpa Shipment
                  </Badge>
                ) : null}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {branchSummary.unmapped.length > 0 ? (
              <div className="rounded-lg border-2 border-zinc-900 bg-[#FFD100]/60 p-2.5 text-[11px]">
                <div className="flex items-center gap-1.5 font-extrabold text-zinc-900">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#E31E24]" />
                  {branchSummary.unmapped.length} Cabang Belum Punya PIC:
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {branchSummary.unmapped.slice(0, 12).map((u) => (
                    <Badge key={u.cabang} variant="neutral" className="text-[10px]">
                      {u.cabang} ({u.count})
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="overflow-x-auto rounded-lg border-2 border-zinc-900">
              <table className="min-w-full divide-y divide-zinc-200 text-left text-[11px]">
                <thead className="bg-zinc-900 text-[10px] font-black uppercase text-white">
                  <tr>
                    <th className="px-2.5 py-1.5">Tipe</th>
                    <th className="px-2.5 py-1.5">Shipment</th>
                    <th className="px-2.5 py-1.5">Toko</th>
                    <th className="px-2.5 py-1.5">Cabang</th>
                    <th className="px-2.5 py-1.5">PIC</th>
                    <th className="px-2.5 py-1.5">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 bg-white">
                  {parseResult.rows.slice(0, 5).map((row) => {
                    const autoPic = row.cabang
                      ? cabangPicMap[row.cabang.toUpperCase()]
                      : undefined;
                    return (
                      <tr key={`${row.tipe}-${row.shipment}`}>
                        <td className="px-2.5 py-1.5">
                          <Badge
                            variant={row.tipe === "DS" ? "info" : "neutral"}
                            className="px-1.5 py-0 text-[10px]"
                          >
                            {row.tipe}
                          </Badge>
                        </td>
                        <td className="px-2.5 py-1.5 font-mono font-bold">
                          {row.shipment}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <strong>{row.kode_toko}</strong> {row.nama_toko}
                        </td>
                        <td className="px-2.5 py-1.5">{row.cabang ?? "-"}</td>
                        <td className="px-2.5 py-1.5">
                          {autoPic ? (
                            <Badge variant="success" className="px-1.5 py-0 text-[10px]">
                              {autoPic}
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                              Belum
                            </Badge>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5">{row.sla ?? "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {progress && isUploading ? (
              <div className="space-y-1.5 rounded-lg border-2 border-zinc-900 bg-[#DBEAFE] p-2.5">
                <div className="flex justify-between text-[11px] font-extrabold text-zinc-900">
                  <span>
                    Batch {progress.currentBatch}/{progress.totalBatches}
                  </span>
                  <span>
                    {progress.processedRows.toLocaleString("id-ID")} /{" "}
                    {progress.totalRows.toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full border border-zinc-900 bg-white">
                  <div
                    className="h-full bg-[#00529B] transition-all"
                    style={{
                      width: `${Math.round(
                        (progress.processedRows / progress.totalRows) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex justify-end">
              <Button
                size="lg"
                onClick={handleUpload}
                disabled={isUploading || isParsing}
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Mengirim...
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" />
                    Upload {parseResult.rows.length.toLocaleString("id-ID")} Data (
                    {activeJam} WIB)
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Rekap Cepat Siapa yang Sudah Update Data Monitoring (Hari Ini & 7 Hari Kebelakang) */}
      <UploadRecap7dPanel refreshToken={recapRefreshToken} todayStr={todayDate} />
    </div>
  );
}
