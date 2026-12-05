"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Loader2,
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
  parseContactsFile,
  type ContactParseResult,
} from "@/lib/upload/csv-excel-parser";
import type { UserRole } from "@/types/database";

const CONTACT_BATCH_SIZE = 1000;

interface ContactsUploaderProps {
  userRole: UserRole;
  initialCount: number;
}

interface ContactUploadSummary {
  totalRawRows: number;
  uniqueRowsSent: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  duplicateInFile: number;
  skippedInvalid: number;
}

export function ContactsUploader({
  userRole,
  initialCount,
}: ContactsUploaderProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseResult, setParseResult] = useState<ContactParseResult | null>(null);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<{
    currentBatch: number;
    totalBatches: number;
    processedRows: number;
    totalRows: number;
  } | null>(null);
  const [summary, setSummary] = useState<ContactUploadSummary | null>(null);

  const isAdmin = userRole === "super_admin";

  async function handleFileSelect(file: File | null) {
    if (!file || !isAdmin) return;

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["csv", "xlsx", "xls"].includes(ext)) {
      setError({
        title: "Format File Salah",
        reason: `File "${file.name}" harus .csv, .xlsx, atau .xls.`,
        action: "Pilih file kontak AC & AM.",
      });
      return;
    }

    setSelectedFile(file);
    setError(null);
    setWarning(null);
    setSummary(null);
    setParseResult(null);
    setIsParsing(true);

    const result = await parseContactsFile(file);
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
    setWarning(null);
    setSummary(null);
    setProgress(null);
  }

  async function handleUpload() {
    if (!parseResult || !isAdmin) return;

    setIsUploading(true);
    setError(null);
    setWarning(null);
    setSummary(null);

    const rows = parseResult.rows;
    const totalBatches = Math.ceil(rows.length / CONTACT_BATCH_SIZE);
    let totalInserted = 0;
    let totalUpdated = 0;
    let totalUnchanged = 0;

    try {
      for (let i = 0; i < totalBatches; i++) {
        const start = i * CONTACT_BATCH_SIZE;
        const batch = rows.slice(start, start + CONTACT_BATCH_SIZE);
        const isLastBatch = i === totalBatches - 1;

        setProgress({
          currentBatch: i + 1,
          totalBatches,
          processedRows: Math.min(start + batch.length, rows.length),
          totalRows: rows.length,
        });

        const res = await fetch("/api/upload/contacts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isLastBatch, rows: batch }),
        });

        const data = await res.json();
        if (!res.ok || !data.ok) {
          setError(
            data.error ?? {
              title: "Gagal Menyimpan Kontak",
              reason: "Terjadi kesalahan saat menyimpan.",
              action: "Ulangi upload.",
            }
          );
          setIsUploading(false);
          return;
        }

        totalInserted += Number(data.insertedCount ?? 0);
        totalUpdated += Number(data.updatedCount ?? 0);
        totalUnchanged += Number(data.unchangedCount ?? 0);
        if (data.warning) setWarning(data.warning);
      }

      setSummary({
        totalRawRows: parseResult.totalRawRows,
        uniqueRowsSent: rows.length,
        insertedCount: totalInserted,
        updatedCount: totalUpdated,
        unchangedCount: totalUnchanged,
        duplicateInFile: parseResult.duplicateInFile,
        skippedInvalid: parseResult.skippedInvalid,
      });
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server.",
        action: "Coba kirim ulang.",
      });
    } finally {
      setIsUploading(false);
    }
  }

  const allSame =
    summary !== null &&
    summary.insertedCount === 0 &&
    summary.updatedCount === 0 &&
    summary.unchangedCount > 0;

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant="info">
          {initialCount.toLocaleString("id-ID")} Toko Terdaftar
        </Badge>
        <InfoPopup content={HELP_CONTENT.uploadContacts} buttonLabel="Info" />
      </div>

      {!isAdmin ? (
        <AlertBanner
          variant="warning"
          title="Khusus Super Admin"
          description="Update Kontak AC & AM Bulanan hanya untuk Super Admin."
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

      {warning ? (
        <AlertBanner
          variant="warning"
          title="Catatan Kolom Cug Toko"
          description={warning}
        />
      ) : null}

      {summary ? (
        <Card className={allSame ? "bg-[#FEF3C7]" : "bg-[#D1FAE5]"}>
          <CardHeader className="pb-2">
            <CardTitle
              className={`flex items-start gap-2 ${
                allSame ? "text-amber-950" : "text-emerald-950"
              }`}
            >
              {allSame ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E31E24]" />
              ) : summary.unchangedCount > 0 ? (
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#00529B]" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800" />
              )}
              <span>
                {allSame
                  ? `Tidak Ada Perubahan — Semua (${summary.unchangedCount.toLocaleString("id-ID")}) Kontak Sudah Sama Persis`
                  : `Proses Kontak Selesai: ${summary.insertedCount.toLocaleString("id-ID")} Toko Baru, ${summary.updatedCount.toLocaleString("id-ID")} Diperbarui`}
              </span>
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-zinc-500">
                  Total Baris File
                </span>
                <p className="text-lg font-black text-zinc-900">
                  {summary.totalRawRows.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-emerald-700">
                  Toko Baru
                </span>
                <p className="text-lg font-black text-emerald-800">
                  {summary.insertedCount.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-[#00529B]">
                  Kontak Diperbarui
                </span>
                <p className="text-lg font-black text-[#00529B]">
                  {summary.updatedCount.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-[#E31E24]">
                  Sudah Sama (Dilewati)
                </span>
                <p className="text-lg font-black text-[#E31E24]">
                  {summary.unchangedCount.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-amber-800">
                  Kembar di File
                </span>
                <p className="text-lg font-black text-amber-900">
                  {summary.duplicateInFile.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-lg border-2 border-zinc-900 bg-white p-2.5">
                <span className="text-[10px] font-bold uppercase text-zinc-500">
                  Kosong / Tidak Valid
                </span>
                <p className="text-lg font-black text-zinc-700">
                  {summary.skippedInvalid.toLocaleString("id-ID")}
                </p>
              </div>
            </div>

            <div className="rounded-xl border-2 border-zinc-900 bg-white p-3 text-xs text-zinc-700">
              {allSame ? (
                <p>
                  <strong>Penjelasan:</strong> Seluruh data kontak toko pada file ini sudah
                  sama persis dengan data yang tersimpan di sistem, sehingga tidak ada yang
                  perlu diubah atau ditambah lagi. Jika ada nomor AC/AM baru, pastikan Anda
                  meng-upload file kontak bulan terbaru yang sudah diperbarui.
                </p>
              ) : (
                <p>
                  <strong>Penjelasan:</strong> Sebanyak{" "}
                  <strong>{summary.insertedCount.toLocaleString("id-ID")}</strong> toko baru
                  ditambahkan dan{" "}
                  <strong>{summary.updatedCount.toLocaleString("id-ID")}</strong> toko
                  diperbarui datanya. Sebanyak{" "}
                  <strong>{summary.unchangedCount.toLocaleString("id-ID")}</strong> toko
                  dilewati karena seluruh datanya masih sama persis.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {isAdmin ? (
        <Card>
          <CardContent className="space-y-3 p-3.5">
            {!selectedFile ? (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-900 bg-[#FFFDF5] px-6 py-10 text-center hover:bg-[#FFF8D6]">
                <UploadCloud className="h-10 w-10 text-[#00529B]" />
                <p className="mt-3 text-sm font-extrabold text-zinc-900">
                  Klik untuk memilih file DataKontakAC&amp;AM (.csv atau .xlsx)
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
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#00529B]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Membaca &amp; merapikan nomor HP...
              </div>
            ) : null}

            {parseResult ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-zinc-800">
                    Preview 5 Toko
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="success">
                      {parseResult.rows.length.toLocaleString("id-ID")} Siap Upload
                    </Badge>
                    {parseResult.duplicateInFile > 0 ? (
                      <Badge variant="warning">
                        {parseResult.duplicateInFile.toLocaleString("id-ID")} Kembar di File
                      </Badge>
                    ) : null}
                    {parseResult.skippedInvalid > 0 ? (
                      <Badge variant="danger">
                        {parseResult.skippedInvalid.toLocaleString("id-ID")} Baris Kosong
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border-2 border-zinc-900">
                  <table className="min-w-full divide-y divide-zinc-200 text-left text-[11px]">
                    <thead className="bg-zinc-900 text-[10px] font-black uppercase text-white">
                      <tr>
                        <th className="px-2.5 py-1.5">Kode</th>
                        <th className="px-2.5 py-1.5">Toko</th>
                        <th className="px-2.5 py-1.5">No Toko</th>
                        <th className="px-2.5 py-1.5">AC</th>
                        <th className="px-2.5 py-1.5">AM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 bg-white">
                      {parseResult.rows.slice(0, 5).map((r) => (
                        <tr key={r.kode_toko}>
                          <td className="px-2.5 py-1.5 font-mono font-bold">
                            {r.kode_toko}
                          </td>
                          <td className="px-2.5 py-1.5 font-semibold">
                            {r.nama_toko}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono">
                            {r.no_toko ?? "-"}
                          </td>
                          <td className="px-2.5 py-1.5">
                            {r.nama_ac ?? "-"} ({r.no_ac ?? "-"})
                          </td>
                          <td className="px-2.5 py-1.5">
                            {r.nama_am ?? "-"} ({r.no_am ?? "-"})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {progress && isUploading ? (
                  <div className="space-y-1.5 rounded-lg border-2 border-zinc-900 bg-[#DBEAFE] p-2.5">
                    <div className="flex justify-between text-[11px] font-extrabold">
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
                        className="h-full bg-[#00529B]"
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
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Simpan {parseResult.rows.length.toLocaleString("id-ID")} Toko
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
