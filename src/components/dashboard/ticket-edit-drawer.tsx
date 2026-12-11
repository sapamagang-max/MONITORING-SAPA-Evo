"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  History,
  Loader2,
  MessageCircle,
  Phone,
  Save,
  Store,
  X,
} from "lucide-react";
import type { WaChatTarget } from "@/components/dashboard/wa-chat-modal";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";
import type { FriendlyError } from "@/lib/error-messages";
import { parseTicketUpdateSource } from "@/lib/ticket-source";
import { formatJamColon, formatJamRange } from "@/lib/utils";
import type {
  GroupedDropdownOptions,
  MonitoringTicket,
  TempadSubmissionLog,
} from "@/types/database";

interface EnrichedTicket extends MonitoringTicket {
  no_toko?: string | null;
}

interface TicketEditDrawerProps {
  ticket: MonitoringTicket | null;
  dropdowns: GroupedDropdownOptions;
  hasNextTicket: boolean;
  onClose: () => void;
  onSaved: (updated: MonitoringTicket, goNext: boolean) => void;
  onOpenWaChat?: (waTarget: WaChatTarget) => void;
}

function CopyButton({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  const [copied, setCopied] = useState(false);

  if (!value) {
    return (
      <span className="text-xs font-semibold text-zinc-400">
        {label}: belum ada
      </span>
    );
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value!);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-900 shadow-[2px_2px_0px_#18181B] transition-all hover:bg-[#FFD100] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none cursor-pointer"
      title={`Salin ${label}: ${value}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-700" />
          <span className="text-emerald-800">Tersalin!</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-[#00529B]" />
          <span>
            Copy {label}: <span className="font-mono">{value}</span>
          </span>
        </>
      )}
    </button>
  );
}

function TicketEditDrawerInner({
  ticket,
  dropdowns,
  hasNextTicket,
  onClose,
  onSaved,
  onOpenWaChat,
}: {
  ticket: MonitoringTicket;
  dropdowns: GroupedDropdownOptions;
  hasNextTicket: boolean;
  onClose: () => void;
  onSaved: (updated: MonitoringTicket, goNext: boolean) => void;
  onOpenWaChat?: (waTarget: WaChatTarget) => void;
}) {
  const [detail, setDetail] = useState<EnrichedTicket>(ticket);
  const [submissionLogs, setSubmissionLogs] = useState<TempadSubmissionLog[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(true);

  const [status, setStatus] = useState(ticket.status || "Belum");
  const [kondisiMotor, setKondisiMotor] = useState(ticket.kondisi_motor ?? "");
  const [jumlahPersonil, setJumlahPersonil] = useState(
    ticket.jumlah_personil !== null && ticket.jumlah_personil !== undefined
      ? String(ticket.jumlah_personil)
      : ""
  );
  const [namaPejabat, setNamaPejabat] = useState(ticket.nama_pejabat ?? "");
  const [kendala, setKendala] = useState(ticket.kendala ?? "");
  const [grouping, setGrouping] = useState(ticket.grouping ?? "");
  const [statusKonfirmasi, setStatusKonfirmasi] = useState(
    ticket.status_konfirmasi_toko ?? ""
  );
  const [inputPusatBantuan, setInputPusatBantuan] = useState(
    ticket.input_pusat_bantuan ?? ""
  );
  const [kategoriPusatBantuan, setKategoriPusatBantuan] = useState(
    ticket.kategori_pusat_bantuan ?? ""
  );
  const [inputAdminTools, setInputAdminTools] = useState(
    ticket.input_admin_tools ?? ""
  );
  const [gli, setGli] = useState(Boolean(ticket.gli));

  const [savingMode, setSavingMode] = useState<"stay" | "next" | null>(null);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const updateSource = parseTicketUpdateSource(detail.updated_by);
  const tempadBaseUrl = (process.env.NEXT_PUBLIC_TEMPAD_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const tempadTokoLink =
    tempadBaseUrl && detail.kode_toko
      ? `${tempadBaseUrl}/?toko=${encodeURIComponent(detail.kode_toko)}`
      : null;

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/tickets/${ticket.id}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.ok) {
          if (data.ticket) {
            setDetail(data.ticket);
          }
          if (Array.isArray(data.submissionLogs)) {
            setSubmissionLogs(data.submissionLogs as TempadSubmissionLog[]);
          }
        }
      })
      .catch(() => {
        // Tetap gunakan data dari tabel jika lookup live gagal
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ticket.id]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleSave(goNext: boolean) {
    setError(null);
    setSaveSuccessMsg(null);
    setSavingMode(goNext ? "next" : "stay");

    const parsedPersonil =
      jumlahPersonil.trim() === "" ? null : Number(jumlahPersonil.trim());

    if (
      parsedPersonil !== null &&
      (!Number.isInteger(parsedPersonil) || parsedPersonil < 0)
    ) {
      setError({
        title: "Jumlah Personil Harus Angka Bulat",
        reason: "Isi angka 0 atau lebih.",
        action: "Kosongkan atau ketik angka bulat.",
      });
      setSavingMode(null);
      return;
    }

    try {
      const res = await fetch(`/api/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          kondisi_motor: kondisiMotor || null,
          jumlah_personil: parsedPersonil,
          nama_pejabat: namaPejabat || null,
          kendala: kendala || null,
          grouping: grouping || null,
          status_konfirmasi_toko: statusKonfirmasi || null,
          input_pusat_bantuan: inputPusatBantuan || null,
          kategori_pusat_bantuan: kategoriPusatBantuan || null,
          input_admin_tools: inputAdminTools || null,
          gli,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Menyimpan",
            reason: "Terjadi kendala saat menyimpan.",
            action: "Coba klik Simpan lagi.",
          }
        );
        setSavingMode(null);
        return;
      }

      if (!goNext) {
        setSaveSuccessMsg("Perubahan berhasil disimpan.");
      }
      onSaved(data.ticket, goNext);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server.",
        action: "Cek internet lalu coba lagi.",
      });
    } finally {
      setSavingMode(null);
    }
  }

  const renderSelect = (
    id: string,
    label: string,
    value: string,
    onChange: (val: string) => void,
    options: string[],
    allowEmpty = true
  ) => {
    const mergedOptions =
      value && !options.includes(value) ? [value, ...options] : options;

    return (
      <div className="space-y-1">
        <label
          htmlFor={id}
          className="block text-xs font-extrabold text-zinc-800"
        >
          {label}
        </label>
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-sm font-semibold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
        >
          {allowEmpty ? <option value="">-- Belum dipilih --</option> : null}
          {mergedOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/50">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <aside
        role="dialog"
        aria-label="Panel Edit Tiket SAPA"
        className="relative z-10 flex h-full w-full max-w-xl flex-col border-l-2 border-zinc-900 bg-[#FFFDF5] shadow-[-6px_0px_0px_#18181B]"
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-zinc-900 bg-[#FFD100] px-5 py-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={detail.tipe === "DS" ? "info" : "neutral"}>
                {detail.tipe}
              </Badge>
              <span className="font-mono text-sm font-black text-zinc-900">
                {detail.shipment}
              </span>
              {detail.sla ? (
                <Badge
                  variant={
                    detail.sla.startsWith("7.") || detail.sla.startsWith("6.")
                      ? "danger"
                      : detail.sla.startsWith("4.") ||
                          detail.sla.startsWith("5.")
                        ? "warning"
                        : "neutral"
                  }
                >
                  {detail.sla}
                </Badge>
              ) : null}
            </div>
            <p className="flex items-center gap-1.5 text-sm font-black text-zinc-900">
              <Store className="h-4 w-4 text-[#00529B]" />
              {detail.kode_toko ?? "-"} &mdash;{" "}
              {detail.nama_toko ?? "Nama Toko Tidak Tersedia"}
            </p>
            <p className="text-xs font-bold text-zinc-800">
              {detail.cabang ?? "-"} ({detail.region ?? "-"}) &bull; Jam{" "}
              {formatJamRange(detail.first_jam, detail.last_jam, detail.jam)}{" "}
              &bull; PIC: {detail.pic || "Belum Dipetakan"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel edit"
            className="rounded-lg border-2 border-zinc-900 bg-white p-1.5 text-zinc-900 hover:bg-[#FFE4E6] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="space-y-3 rounded-xl border-2 border-zinc-900 bg-white p-3.5 text-xs shadow-[2px_2px_0px_#18181B]">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div>
                <span className="block font-bold text-zinc-500">Konsumen</span>
                <span className="font-extrabold text-zinc-900">
                  {detail.nama_konsumen ?? "-"}
                </span>
              </div>
              <div>
                <span className="block font-bold text-zinc-500">Status Pusat</span>
                <span className="font-extrabold text-zinc-900">
                  {detail.status_order_pusat ?? "-"}
                </span>
              </div>
              <div>
                <span className="block font-bold text-zinc-500">Order / Kirim</span>
                <span className="font-extrabold text-zinc-900">
                  {detail.order_type ?? "-"} ({detail.ship_hour ?? "-"})
                </span>
              </div>
              <div>
                <span className="block font-bold text-zinc-500">Pembayaran</span>
                <span className="font-extrabold text-zinc-900">
                  {detail.payment ?? "-"}
                </span>
              </div>
              <div>
                <span className="block font-bold text-zinc-500">AC</span>
                <span className="font-extrabold text-zinc-900">
                  {detail.nama_ac ?? "-"}
                </span>
              </div>
              <div>
                <span className="block font-bold text-zinc-500">AM</span>
                <span className="font-extrabold text-zinc-900">
                  {detail.nama_am ?? "-"}
                </span>
              </div>
            </div>

            <div className="border-t border-zinc-200 pt-2.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-zinc-800">
                  <Clock className="h-3.5 w-3.5 text-[#00529B]" />
                  Riwayat Muncul di Pembaruan Jam:{" "}
                  <span className="font-mono text-[#00529B]">
                    {formatJamRange(detail.first_jam, detail.last_jam, detail.jam)}
                  </span>
                </span>
                {detail.is_in_latest_pull === false && detail.latest_pull_jam ? (
                  <Badge variant="warning">
                    Tidak ada di tarikan {formatJamColon(detail.latest_pull_jam)}
                  </Badge>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(detail.jam_history && detail.jam_history.length > 0
                  ? detail.jam_history
                  : [detail.jam]
                ).map((j) => (
                  <span
                    key={j}
                    className="rounded-md border border-zinc-900 bg-[#FFFDF5] px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-900"
                  >
                    {formatJamColon(j)}
                  </span>
                ))}
              </div>
            </div>

            <div className="border-t border-zinc-200 pt-2.5">
              <div className="mb-2 flex items-center gap-1.5 font-extrabold text-zinc-800">
                <Phone className="h-3.5 w-3.5 text-[#00529B]" />
                <span>Kontak Cepat</span>
                {loadingDetail ? (
                  <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {onOpenWaChat ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenWaChat({
                        mode: "ticket",
                        cabang: detail.cabang ?? "-",
                        namaAc: detail.nama_ac ?? "AC",
                        noAc: detail.no_ac,
                        namaAm: detail.nama_am,
                        noAm: detail.no_am,
                        kodeToko: detail.kode_toko,
                        namaToko: detail.nama_toko,
                        noToko: detail.no_toko,
                        tarikanTerbaru: detail.latest_pull_jam ?? detail.jam,
                        ticket: detail,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#25D366] px-2.5 py-1.5 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] hover:bg-[#1EBE5D] cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Chat WA AC
                  </button>
                ) : null}
                <CopyButton label="No AC" value={detail.no_ac} />
                <CopyButton label="No AM" value={detail.no_am} />
                <CopyButton label="No Toko" value={detail.no_toko} />
                <CopyButton label="Shipment" value={detail.shipment} />
                {tempadTokoLink ? (
                  <CopyButton label="Link TemPad Toko" value={tempadTokoLink} />
                ) : null}
              </div>
            </div>
          </div>

          {updateSource.kind === "TOKO" ||
          updateSource.kind === "AC" ||
          updateSource.kind === "AM" ? (
            <div
              className={`rounded-xl border-2 border-zinc-900 p-3 text-xs shadow-[2px_2px_0px_#18181B] ${
                updateSource.kind === "TOKO" ? "bg-[#E7F8ED]" : "bg-[#DBEAFE]"
              }`}
            >
              <p className="font-black text-zinc-900">
                Laporan Terkini dari TemPad-SAPA ({updateSource.badgeLabel})
              </p>
              <p className="mt-0.5 font-semibold text-zinc-700">
                Diinput oleh: <strong>{updateSource.actorName}</strong>
                {detail.kondisi_motor ? ` • Motor: ${detail.kondisi_motor}` : ""}
                {typeof detail.jumlah_personil === "number"
                  ? ` • Personil: ${detail.jumlah_personil}`
                  : ""}
              </p>
            </div>
          ) : null}

          {submissionLogs.length > 0 ? (
            <div className="space-y-2 rounded-xl border-2 border-zinc-900 bg-white p-3 text-xs shadow-[2px_2px_0px_#18181B]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-black text-zinc-900">
                  <History className="h-3.5 w-3.5 text-[#00529B]" />
                  Riwayat Laporan TemPad-SAPA ({submissionLogs.length})
                </span>
                <span className="text-[10px] font-bold text-zinc-500">
                  Terbaru di atas
                </span>
              </div>
              <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                {submissionLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-zinc-200 bg-[#FFFDF5] p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            log.actor_role === "TOKO"
                              ? "success"
                              : log.actor_role === "AC" || log.actor_role === "AM"
                                ? "info"
                                : "neutral"
                          }
                        >
                          {log.actor_role}
                        </Badge>
                        <span className="font-extrabold text-zinc-900">
                          {log.actor_name || "-"}
                          {log.actor_position ? ` (${log.actor_position})` : ""}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-zinc-500">
                        {new Date(log.created_at).toLocaleString("id-ID", {
                          timeZone: "Asia/Jakarta",
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        WIB
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-semibold text-zinc-700">
                      {log.submitted_status ? (
                        <span>
                          Status: <strong>{log.submitted_status}</strong>
                        </span>
                      ) : null}
                      {log.submitted_grouping ? (
                        <span>
                          Grouping: <strong>{log.submitted_grouping}</strong>
                        </span>
                      ) : null}
                      {log.submitted_kondisi_motor ? (
                        <span>Motor: {log.submitted_kondisi_motor}</span>
                      ) : null}
                      {typeof log.submitted_jumlah_personil === "number" ? (
                        <span>Personil: {log.submitted_jumlah_personil}</span>
                      ) : null}
                    </div>
                    {log.submitted_kendala ? (
                      <p className="mt-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-zinc-800 border border-zinc-200">
                        {log.submitted_kendala}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {error ? (
            <AlertBanner
              variant="error"
              title={error.title}
              description={error.reason}
              actionHint={error.action}
            />
          ) : null}

          {saveSuccessMsg ? (
            <AlertBanner variant="success" title={saveSuccessMsg} />
          ) : null}

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {renderSelect(
                "edit-status",
                "Status Penanganan PIC",
                status,
                setStatus,
                Array.from(
                  new Set([
                    ...(dropdowns.status ?? ["Belum", "Proses", "Selesai"]),
                    "Sudah Batal",
                    "Sudah Dikirim",
                  ])
                ),
                false
              )}

              {renderSelect(
                "edit-konfirmasi",
                "Status Konfirmasi Toko",
                statusKonfirmasi,
                setStatusKonfirmasi,
                dropdowns.status_konfirmasi ?? []
              )}

              {renderSelect(
                "edit-grouping",
                "Grouping Kendala",
                grouping,
                setGrouping,
                dropdowns.grouping ?? []
              )}

              {renderSelect(
                "edit-motor",
                "Kondisi Motor",
                kondisiMotor,
                setKondisiMotor,
                dropdowns.kondisi_motor ?? []
              )}

              <div className="space-y-1">
                <label
                  htmlFor="edit-personil"
                  className="block text-xs font-extrabold text-zinc-800"
                >
                  Jumlah Personil Toko
                </label>
                <input
                  id="edit-personil"
                  type="number"
                  min={0}
                  max={999}
                  placeholder="Contoh: 3"
                  value={jumlahPersonil}
                  onChange={(e) => setJumlahPersonil(e.target.value)}
                  className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-sm font-bold text-zinc-900 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="edit-pejabat"
                  className="block text-xs font-extrabold text-zinc-800"
                >
                  Nama Pejabat Toko
                </label>
                <input
                  id="edit-pejabat"
                  type="text"
                  placeholder="Contoh: Pak Budi (COS)"
                  value={namaPejabat}
                  onChange={(e) => setNamaPejabat(e.target.value)}
                  className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-sm font-semibold text-zinc-900 focus:outline-none"
                />
              </div>

              {renderSelect(
                "edit-pusat-bantuan",
                "Input Pusat Bantuan",
                inputPusatBantuan,
                setInputPusatBantuan,
                dropdowns.input_pusat_bantuan ?? []
              )}

              {renderSelect(
                "edit-kategori-pb",
                "Kategori Pusat Bantuan",
                kategoriPusatBantuan,
                setKategoriPusatBantuan,
                dropdowns.kategori_pusat_bantuan ?? []
              )}

              {renderSelect(
                "edit-admin-tools",
                "Input Admin Tools",
                inputAdminTools,
                setInputAdminTools,
                dropdowns.input_admin_tools ?? []
              )}

              <div className="flex items-center justify-between rounded-lg border-2 border-zinc-900 bg-white px-3 py-2">
                <InfoTip
                  label="Tandai GLI"
                  explanation="Aktifkan jika pesanan ini termasuk tindak lanjut tim GLI."
                  className="text-xs font-extrabold text-zinc-800"
                />
                <button
                  type="button"
                  role="switch"
                  aria-checked={gli}
                  onClick={() => setGli((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-zinc-900 transition-colors cursor-pointer ${
                    gli ? "bg-[#00529B]" : "bg-zinc-200"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full border border-zinc-900 bg-white transition-transform ${
                      gli ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="edit-kendala"
                className="block text-xs font-extrabold text-zinc-800"
              >
                Catatan Kendala &amp; Tindak Lanjut
              </label>
              <textarea
                id="edit-kendala"
                rows={3}
                placeholder="Tulis hasil konfirmasi toko atau kendala pengiriman di sini..."
                value={kendala}
                onChange={(e) => setKendala(e.target.value)}
                className="w-full rounded-lg border-2 border-zinc-900 bg-white p-2.5 text-sm font-medium text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
              />
            </div>

            {detail.updated_by ? (
              <p className="text-[11px] font-semibold text-zinc-500">
                Terakhir diperbarui oleh {detail.updated_by} pada{" "}
                {new Date(detail.updated_at).toLocaleString("id-ID", {
                  timeZone: "Asia/Jakarta",
                })}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-zinc-900 bg-white px-5 py-3.5">
          <Button variant="ghost" onClick={onClose} disabled={savingMode !== null}>
            Tutup
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => void handleSave(false)}
              disabled={savingMode !== null}
            >
              {savingMode === "stay" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Simpan
            </Button>

            <Button
              variant="yellow"
              onClick={() => void handleSave(true)}
              disabled={savingMode !== null || !hasNextTicket}
            >
              {savingMode === "next" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              Simpan &amp; Tiket Berikutnya
            </Button>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function TicketEditDrawer({
  ticket,
  dropdowns,
  hasNextTicket,
  onClose,
  onSaved,
  onOpenWaChat,
}: TicketEditDrawerProps) {
  if (!ticket) return null;

  return (
    <TicketEditDrawerInner
      key={ticket.id}
      ticket={ticket}
      dropdowns={dropdowns}
      hasNextTicket={hasNextTicket}
      onClose={onClose}
      onSaved={onSaved}
      onOpenWaChat={onOpenWaChat}
    />
  );
}
