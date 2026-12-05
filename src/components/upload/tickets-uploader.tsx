"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Loader2,
  SlidersHorizontal,
  UploadCloud,
  X,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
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
}

interface UploadSummary {
  insertedCount: number;
  updatedCount: number;
  mappedPicCount: number;
  enrichedContactsCount: number;
  dsCount: number;
  regCount: number;
  tanggal: string;
  jam: string;
}

export function TicketsUploader({
  cabangPicMap,
  masterTokoCount,
}: TicketsUploaderProps) {
  const [todayDate] = useState<string>(() => getTodayDateWIB());
  const [autoJam] = useState<string>(() => getCurrentHourWIB());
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

    setIsUploading(true);
    setError(null);
    setSummary(null);

    const rows = parseResult.rows;
    const totalBatches = Math.ceil(rows.length / BATCH_SIZE);

    let totalInserted = 0;
    let totalUpdated = 0;
    let totalMappedPic = 0;
    let totalEnrichedContacts = 0;
    let totalDs = 0;
    let totalReg = 0;
    let savedTanggal = todayDate;
    let savedJam = activeJam;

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
            jam: activeJam,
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
        totalMappedPic += Number(data.mappedPicCount ?? 0);
        totalEnrichedContacts += Number(data.enrichedContactsCount ?? 0);
        totalDs += Number(data.dsCount ?? 0);
        totalReg += Number(data.regCount ?? 0);
        if (data.tanggal) savedTanggal = data.tanggal;
        if (data.jam) savedJam = data.jam;
      }

      setSummary({
        insertedCount: totalInserted,
        updatedCount: totalUpdated,
        mappedPicCount: totalMappedPic,
        enrichedContactsCount: totalEnrichedContacts,
        dsCount: totalDs,
        regCount: totalReg,
        tanggal: savedTanggal,
        jam: savedJam,
      });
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

  return (
    <div className="space-y-3.5">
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
            {useManualJam ? "Jam Otomatis" : "Ubah Jam"}
          </button>
        </div>

        <InfoPopup content={HELP_CONTENT.uploadTickets} buttonLabel="Info" />
      </div>

      {useManualJam ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] p-3 shadow-[2px_2px_0px_#18181B]">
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
          <input
            type="text"
            value={manualJam}
            onChange={(e) => setManualJam(e.target.value)}
            disabled={isUploading}
            placeholder="09.00"
            className="h-7 w-20 rounded-md border-2 border-zinc-900 bg-white px-2 text-center font-mono text-xs font-bold"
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

      {summary ? (
        <Card className="bg-[#D1FAE5]">
          <CardHeader className="pb-1">
            <CardTitle className="flex items-center gap-1.5 text-emerald-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-800" />
              Upload Selesai ({summary.jam} WIB)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2">
                <span className="text-[10px] font-bold text-zinc-500">Baru</span>
                <p className="text-base font-black text-emerald-800">
                  {summary.insertedCount.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2">
                <span className="text-[10px] font-bold text-zinc-500">Update</span>
                <p className="text-base font-black text-[#00529B]">
                  {summary.updatedCount.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2">
                <span className="text-[10px] font-bold text-zinc-500">DS / REG</span>
                <p className="text-xs font-black text-zinc-900">
                  {summary.dsCount.toLocaleString("id-ID")} /{" "}
                  {summary.regCount.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2">
                <span className="text-[10px] font-bold text-zinc-500">PIC / Kontak</span>
                <p className="text-xs font-black text-zinc-900">
                  {summary.mappedPicCount.toLocaleString("id-ID")} /{" "}
                  {summary.enrichedContactsCount.toLocaleString("id-ID")}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link href="/monitoring">
                <Button size="sm">Buka Monitoring</Button>
              </Link>
              <Button variant="outline" size="sm" onClick={clearFile}>
                Upload Lagi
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
                  {parseResult.rows.length.toLocaleString("id-ID")} Siap
                </Badge>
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
                    Upload {parseResult.rows.length.toLocaleString("id-ID")} Data
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
