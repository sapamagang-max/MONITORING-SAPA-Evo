import type { StoreGroupDetail } from "@/types/database";
import { getEffectiveSlaDisplay, isDaySlaLabel } from "@/lib/day-sla";
import {
  formatJamColon,
  formatJamRange,
  formatTanggalIndo,
  getCurrentHourWIB,
  getTodayDateWIB,
} from "@/lib/utils";
import type { MonitoringTicket } from "@/types/database";

export type WaTemplateKategori =
  | "ac_followup"
  | "ac_urgent"
  | "store_followup"
  | "ticket_detail"
  | "pengajuan_feedback";

export type WaTemplateAutoRule =
  | "manual"
  | "default_ac"
  | "if_over_12h"
  | "default_store"
  | "default_ticket";

export interface WaTemplateRecord {
  id: number;
  nama: string;
  kategori: WaTemplateKategori;
  isi_template: string;
  auto_rule: WaTemplateAutoRule;
  is_active: boolean;
  created_by: string | null;
  owner_user_id?: string | null;
  is_shared?: boolean;
  updated_at: string;
}

export interface WaContextData {
  mode: "ac" | "store" | "ticket";
  tanggal: string;
  tarikanTerbaru?: string | null;
  picLogin: string;
  namaPanggilan?: string | null;
  noKantorPic?: string | null;
  signaturePic?: string | null;
  cabang: string;
  namaAc: string;
  noAc: string | null;
  namaAm?: string | null;
  noAm?: string | null;
  kodeToko?: string | null;
  namaToko?: string | null;
  noToko?: string | null;
  totalToko?: number;
  totalShipment?: number;
  totalPending?: number;
  totalSelesai?: number;
  jumlahDs?: number;
  jumlahReg?: number;
  slaTerberat?: string | null;
  stores?: StoreGroupDetail[];
  ticket?: MonitoringTicket | null;
  /** Variabel tambahan opsional (mis. daftar pengajuan AC/AM) */
  customVars?: Record<string, string>;
}

export interface WaVariableDefinition {
  key: string;
  label: string;
  group: "Waktu & Sapaan" | "Kontak & Lokasi" | "Angka Rekap" | "Daftar & Detail";
  description: string;
}

export const WA_TEMPLATE_VARIABLES: WaVariableDefinition[] = [
  {
    key: "sapaan",
    label: "{{sapaan}}",
    group: "Waktu & Sapaan",
    description: "Otomatis Pagi / Siang / Sore / Malam sesuai jam WIB",
  },
  {
    key: "tanggal",
    label: "{{tanggal}}",
    group: "Waktu & Sapaan",
    description: "Tanggal data monitoring (format Indonesia)",
  },
  {
    key: "jam_sekarang",
    label: "{{jam_sekarang}}",
    group: "Waktu & Sapaan",
    description: "Jam saat pesan dikirim (WIB)",
  },
  {
    key: "tarikan_terbaru",
    label: "{{tarikan_terbaru}}",
    group: "Waktu & Sapaan",
    description: "Jam upload pembaruan terakhir hari ini",
  },
  {
    key: "nama_ac",
    label: "{{nama_ac}}",
    group: "Kontak & Lokasi",
    description: "Nama Area Coordinator (AC)",
  },
  {
    key: "no_ac",
    label: "{{no_ac}}",
    group: "Kontak & Lokasi",
    description: "Nomor HP/WA AC",
  },
  {
    key: "nama_am",
    label: "{{nama_am}}",
    group: "Kontak & Lokasi",
    description: "Nama Area Manager (AM)",
  },
  {
    key: "cabang",
    label: "{{cabang}}",
    group: "Kontak & Lokasi",
    description: "Nama Cabang / DC",
  },
  {
    key: "kode_toko",
    label: "{{kode_toko}}",
    group: "Kontak & Lokasi",
    description: "Kode toko (jika mode Per Toko / Shipment)",
  },
  {
    key: "nama_toko",
    label: "{{nama_toko}}",
    group: "Kontak & Lokasi",
    description: "Nama toko",
  },
  {
    key: "no_toko",
    label: "{{no_toko}}",
    group: "Kontak & Lokasi",
    description: "Nomor telepon/Cug toko",
  },
  {
    key: "nama_pic",
    label: "{{nama_pic}}",
    group: "Kontak & Lokasi",
    description: "Nama panggilan (jika diisi) atau nama akun PIC",
  },
  {
    key: "nama_panggilan",
    label: "{{nama_panggilan}}",
    group: "Kontak & Lokasi",
    description: "Nama panggilan pribadi PIC dari menu Profil PIC",
  },
  {
    key: "no_kantor_pic",
    label: "{{no_kantor_pic}}",
    group: "Kontak & Lokasi",
    description: "Nomor HP/WA kantor PIC dari menu Profil PIC",
  },
  {
    key: "signature_pic",
    label: "{{signature_pic}}",
    group: "Kontak & Lokasi",
    description: "Signature WA pribadi PIC dari menu Profil PIC",
  },
  {
    key: "total_toko",
    label: "{{total_toko}}",
    group: "Angka Rekap",
    description: "Jumlah toko di bawah AC",
  },
  {
    key: "total_shipment",
    label: "{{total_shipment}}",
    group: "Angka Rekap",
    description: "Total seluruh shipment unik",
  },
  {
    key: "total_pending",
    label: "{{total_pending}}",
    group: "Angka Rekap",
    description: "Jumlah pesanan pending (belum selesai)",
  },
  {
    key: "total_selesai",
    label: "{{total_selesai}}",
    group: "Angka Rekap",
    description: "Jumlah pesanan selesai",
  },
  {
    key: "jumlah_ds",
    label: "{{jumlah_ds}}",
    group: "Angka Rekap",
    description: "Jumlah shipment Darkstore (DS)",
  },
  {
    key: "jumlah_reg",
    label: "{{jumlah_reg}}",
    group: "Angka Rekap",
    description: "Jumlah shipment Reguler (REG)",
  },
  {
    key: "jumlah_lewat_12_jam",
    label: "{{jumlah_lewat_12_jam}}",
    group: "Angka Rekap",
    description: "Jumlah pesanan pending SLA 7. > 12 Jam",
  },
  {
    key: "sla_terberat",
    label: "{{sla_terberat}}",
    group: "Angka Rekap",
    description: "Kategori SLA paling tinggi saat ini",
  },
  {
    key: "catatan_prioritas",
    label: "{{catatan_prioritas}}",
    group: "Daftar & Detail",
    description: "Kalimat peringatan otomatis bila ada > 12 Jam",
  },
  {
    key: "daftar_toko",
    label: "{{daftar_toko}}",
    group: "Daftar & Detail",
    description: "Daftar otomatis tiap toko + jumlah pending + SLA",
  },
  {
    key: "daftar_shipment",
    label: "{{daftar_shipment}}",
    group: "Daftar & Detail",
    description: "Daftar shipment + toko + rentang jam (08:00 - 21:00) + SLA",
  },
  {
    key: "shipment",
    label: "{{shipment}}",
    group: "Daftar & Detail",
    description: "Nomor shipment (khusus 1 tiket)",
  },
  {
    key: "tipe",
    label: "{{tipe}}",
    group: "Daftar & Detail",
    description: "Tipe layanan DS / REG",
  },
  {
    key: "sla",
    label: "{{sla}}",
    group: "Daftar & Detail",
    description: "Kategori SLA tiket",
  },
  {
    key: "jam_muncul",
    label: "{{jam_muncul}}",
    group: "Daftar & Detail",
    description: "Rentang jam muncul mis. 08:00 - 21:00",
  },
  {
    key: "status_pusat",
    label: "{{status_pusat}}",
    group: "Daftar & Detail",
    description: "Status order dari dashboard pusat",
  },
  {
    key: "status_pic",
    label: "{{status_pic}}",
    group: "Daftar & Detail",
    description: "Status penanganan PIC saat ini",
  },
  {
    key: "kendala",
    label: "{{kendala}}",
    group: "Daftar & Detail",
    description: "Catatan kendala pada tiket",
  },
  {
    key: "nama_konsumen",
    label: "{{nama_konsumen}}",
    group: "Daftar & Detail",
    description: "Nama konsumen",
  },
  {
    key: "payment",
    label: "{{payment}}",
    group: "Daftar & Detail",
    description: "Metode pembayaran",
  },
  {
    key: "link_tempad",
    label: "{{link_tempad}}",
    group: "Kontak & Lokasi",
    description:
      "Link khusus TemPad otomatis (link AC saat mode AC, link Toko saat mode Toko/Shipment)",
  },
  {
    key: "link_tempad_ac",
    label: "{{link_tempad_ac}}",
    group: "Kontak & Lokasi",
    description:
      "Link langsung Spreadsheet AC (contoh: .../ac-am/acABDULSALIM)",
  },
  {
    key: "link_tempad_am",
    label: "{{link_tempad_am}}",
    group: "Kontak & Lokasi",
    description:
      "Link langsung Spreadsheet AM (contoh: .../ac-am/amNAMAAM)",
  },
  {
    key: "link_tempad_toko",
    label: "{{link_tempad_toko}}",
    group: "Kontak & Lokasi",
    description:
      "Link menu Anak Toko TemPad-SAPA (.../toko — tinggal ketik Kode/Nama Toko)",
  },
];

export const DEFAULT_TEMPAD_BASE_URL =
  "https://tempad-sapa-production.up.railway.app";

export function getTempadBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_TEMPAD_URL || DEFAULT_TEMPAD_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
}

function normalizeAlnumSlug(raw: string | null | undefined): string {
  return (raw ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
}

export function buildTempadSupervisorUrl(
  role: "AC" | "AM",
  supervisorName: string | null | undefined,
  baseUrl = getTempadBaseUrl()
): string {
  const cleanName = normalizeAlnumSlug(supervisorName);
  if (!baseUrl || cleanName.length < 2) return "";
  const prefix = role === "AM" ? "am" : "ac";
  return `${baseUrl}/ac-am/${prefix}${cleanName}`;
}

export function buildTempadTokoPortalUrl(
  baseUrl = getTempadBaseUrl()
): string {
  if (!baseUrl) return "";
  return `${baseUrl}/toko`;
}

export function buildTempadTokoUrl(
  kodeToko?: string | null,
  baseUrl = getTempadBaseUrl()
): string {
  void kodeToko;
  return buildTempadTokoPortalUrl(baseUrl);
}

export const PENGAJUAN_FEEDBACK_VARIABLES: WaVariableDefinition[] = [
  ...WA_TEMPLATE_VARIABLES.filter((v) =>
    [
      "sapaan",
      "tanggal",
      "jam_sekarang",
      "nama_ac",
      "nama_am",
      "cabang",
      "nama_pic",
      "nama_panggilan",
      "no_kantor_pic",
      "signature_pic",
      "link_tempad",
      "link_tempad_ac",
      "link_tempad_am",
    ].includes(v.key)
  ),
  {
    key: "nama_penerima",
    label: "{{nama_penerima}}",
    group: "Kontak & Lokasi",
    description: "Nama AC atau AM penerima pesan balasan",
  },
  {
    key: "jabatan_penerima",
    label: "{{jabatan_penerima}}",
    group: "Kontak & Lokasi",
    description: "Label jabatan penerima (AC atau AM)",
  },
  {
    key: "total_pesanan",
    label: "{{total_pesanan}}",
    group: "Angka Rekap",
    description: "Total pesanan yang dicentang dalam balasan ini",
  },
  {
    key: "jumlah_belum_bisa",
    label: "{{jumlah_belum_bisa}}",
    group: "Angka Rekap",
    description: "Jumlah pesanan yang perlu diproses ulang / tindak lanjut",
  },
  {
    key: "jumlah_belum_proses",
    label: "{{jumlah_belum_proses}}",
    group: "Angka Rekap",
    description: "Jumlah pesanan yang status PIC-nya masih Belum diproses",
  },
  {
    key: "jumlah_selesai",
    label: "{{jumlah_selesai}}",
    group: "Angka Rekap",
    description: "Jumlah pesanan yang sudah selesai diproses PIC",
  },
  {
    key: "daftar_pesanan",
    label: "{{daftar_pesanan}}",
    group: "Daftar & Detail",
    description: "Daftar lengkap semua pesanan dipilih beserta status PIC terkini",
  },
  {
    key: "daftar_belum_bisa",
    label: "{{daftar_belum_bisa}}",
    group: "Daftar & Detail",
    description: "Daftar pesanan yang belum bisa diproses / butuh proses ulang AC",
  },
  {
    key: "daftar_belum_proses",
    label: "{{daftar_belum_proses}}",
    group: "Daftar & Detail",
    description: "Daftar pesanan yang statusnya masih Belum diproses PIC",
  },
  {
    key: "daftar_selesai",
    label: "{{daftar_selesai}}",
    group: "Daftar & Detail",
    description: "Daftar pesanan yang sudah selesai diproses PIC",
  },
];

export const DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES: WaTemplateRecord[] = [
  {
    id: -101,
    nama: "Balasan Pengajuan Simpel (Semua Status)",
    kategori: "pengajuan_feedback",
    auto_rule: "manual",
    is_active: true,
    created_by: "SYSTEM",
    owner_user_id: null,
    is_shared: true,
    updated_at: new Date().toISOString(),
    isi_template: [
      "{{sapaan}} Bapak/Ibu {{jabatan_penerima}} *{{nama_penerima}}* ({{cabang}}),",
      "",
      "Berikut status update *{{total_pesanan}} pesanan pengajuan* Anda di Monitoring SAPA:",
      "",
      "{{daftar_pesanan}}",
      "",
      "Mohon dicek kembali. Pesanan yang masih *Belum* diproses masih dalam antrean tim kami, sedangkan yang ditolak/POD terkunci silakan ditindaklanjuti atau diajukan ulang ya 🙏",
      "Link TemPad: {{link_tempad}}",
      "",
      "Terima kasih.",
      "{{signature_pic}}",
    ].join("\n"),
  },
  {
    id: -102,
    nama: "Balasan Terkelompok (Per Status)",
    kategori: "pengajuan_feedback",
    auto_rule: "manual",
    is_active: true,
    created_by: "SYSTEM",
    owner_user_id: null,
    is_shared: true,
    updated_at: new Date().toISOString(),
    isi_template: [
      "{{sapaan}} Bapak/Ibu {{jabatan_penerima}} *{{nama_penerima}}* ({{cabang}}),",
      "",
      "Rekap hasil pengecekan *{{total_pesanan}} pengajuan*:",
      "",
      "*1. PERLU PROSES ULANG / TINDAK LANJUT ({{jumlah_belum_bisa}}):*",
      "{{daftar_belum_bisa}}",
      "",
      "*2. BELUM DIPROSES PIC ({{jumlah_belum_proses}}):*",
      "{{daftar_belum_proses}}",
      "",
      "*3. SUDAH SELESAI DIPROSES ({{jumlah_selesai}}):*",
      "{{daftar_selesai}}",
      "",
      "Link TemPad: {{link_tempad}}",
      "Terima kasih 🙏",
      "{{signature_pic}}",
    ].join("\n"),
  },
];

export const DEFAULT_LOCAL_TEMPLATES: WaTemplateRecord[] = [
  {
    id: -1,
    nama: "Follow-Up AC (Standar)",
    kategori: "ac_followup",
    auto_rule: "manual",
    is_active: true,
    created_by: "SYSTEM",
    owner_user_id: null,
    is_shared: true,
    updated_at: new Date().toISOString(),
    isi_template: [
      "{{sapaan}} Bapak/Ibu *{{nama_ac}}* ({{cabang}}),",
      "Mohon bantu koordinasinya terkait pesanan SAPA yang masih pending per update {{tarikan_terbaru}} ({{tanggal}}).",
      "",
      "Ringkasan Area:",
      "• Jumlah Toko: *{{total_toko}} toko*",
      "• Total Pending: *{{total_pending}} shipment* (DS: {{jumlah_ds}} | REG: {{jumlah_reg}})",
      "• SLA Terberat: *{{sla_terberat}}*",
      "{{catatan_prioritas}}",
      "",
      "Rincian per Toko:",
      "{{daftar_toko}}",
      "",
      "Link Pengisian Cepat TemPad:",
      "{{link_tempad_ac}}",
      "",
      "Mohon infonya jika ada kendala atau tindak lanjut di toko. Terima kasih 🙏",
      "— {{nama_pic}} (Tim Monitoring SAPA HO)",
    ].join("\n"),
  },
  {
    id: -2,
    nama: "Prioritas Urgent AC (> 12 Jam)",
    kategori: "ac_urgent",
    auto_rule: "manual",
    is_active: true,
    created_by: "SYSTEM",
    owner_user_id: null,
    is_shared: true,
    updated_at: new Date().toISOString(),
    isi_template: [
      "{{sapaan}} Bapak/Ibu *{{nama_ac}}* ({{cabang}}) ⚠️",
      "*PRIORITAS SEGERA:* Terdapat *{{jumlah_lewat_12_jam}} pesanan* yang sudah melewati SLA *> 12 Jam* per pembaruan jam {{tarikan_terbaru}}.",
      "",
      "Total di bawah pengawasan Anda:",
      "• Toko terdampak: *{{total_toko}} toko*",
      "• Total Pending: *{{total_pending}} shipment*",
      "• SLA tertinggi: *{{sla_terberat}}*",
      "",
      "Daftar Toko & Jumlah Pending:",
      "{{daftar_toko}}",
      "",
      "Daftar Shipment Prioritas:",
      "{{daftar_shipment}}",
      "",
      "Link Pengisian Cepat TemPad:",
      "{{link_tempad_ac}}",
      "",
      "Mohon bantu follow-up cepat ke toko terkait agar tidak terjadi kendala lebih lanjut. Terima kasih 🙏",
      "— {{nama_pic}} (HO SAPA)",
    ].join("\n"),
  },
  {
    id: -3,
    nama: "Follow-Up Per Toko ke AC",
    kategori: "store_followup",
    auto_rule: "manual",
    is_active: true,
    created_by: "SYSTEM",
    owner_user_id: null,
    is_shared: true,
    updated_at: new Date().toISOString(),
    isi_template: [
      "{{sapaan}} Bapak/Ibu *{{nama_ac}}*,",
      "Mohon bantu cek toko *{{kode_toko}} - {{nama_toko}}* ({{cabang}}) untuk pesanan SAPA yang masih pending ({{tanggal}}):",
      "",
      "• Total Pending: *{{total_pending}} shipment* (DS: {{jumlah_ds}} | REG: {{jumlah_reg}})",
      "• SLA Terberat: *{{sla_terberat}}*",
      "{{catatan_prioritas}}",
      "",
      "Detail Shipment:",
      "{{daftar_shipment}}",
      "",
      "Link TemPad Toko: {{link_tempad_toko}}",
      "Link TemPad AC: {{link_tempad_ac}}",
      "",
      "Mohon bantu konfirmasi ke tim toko ya Pak/Bu. Terima kasih 🙏",
      "— {{nama_pic}} (HO SAPA)",
    ].join("\n"),
  },
  {
    id: -4,
    nama: "Tanya Detail 1 Shipment ke AC",
    kategori: "ticket_detail",
    auto_rule: "manual",
    is_active: true,
    created_by: "SYSTEM",
    owner_user_id: null,
    is_shared: true,
    updated_at: new Date().toISOString(),
    isi_template: [
      "{{sapaan}} Bapak/Ibu *{{nama_ac}}*,",
      "Mohon bantu pengecekan 1 pesanan SAPA berikut ({{tanggal}}):",
      "",
      "• Toko: *{{kode_toko}} - {{nama_toko}}* ({{cabang}})",
      "• No. Shipment: *{{shipment}}* ({{tipe}})",
      "• SLA Saat Ini: *{{sla}}*",
      "• Muncul di Tarikan: *{{jam_muncul}}*",
      "• Status Pusat: {{status_pusat}}",
      "• Konsumen: {{nama_konsumen}} ({{payment}})",
      "• Catatan/Kendala: {{kendala}}",
      "",
      "Mohon bantu konfirmasinya apakah pesanan ini sedang diproses/terkendala di toko ya Pak/Bu. Terima kasih 🙏",
      "— {{nama_pic}} (HO SAPA)",
    ].join("\n"),
  },
];

export function getAutoSapaanWIB(): string {
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr);
  if (hour >= 4 && hour < 11) return "Selamat Pagi";
  if (hour >= 11 && hour < 15) return "Selamat Siang";
  if (hour >= 15 && hour < 18) return "Selamat Sore";
  return "Selamat Malam";
}

export function normalizeWaPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function formatReadableWaPhone(phone: string | null | undefined): string {
  const norm = normalizeWaPhone(phone);
  if (!norm) return "";
  if (norm.startsWith("62") && norm.length >= 10) {
    const body = norm.slice(2);
    const p1 = body.slice(0, 3);
    const p2 = body.slice(3, 7);
    const p3 = body.slice(7);
    return `+62 ${p1}-${p2}${p3 ? `-${p3}` : ""}`;
  }
  return `+${norm}`;
}

export function isOwnedByCurrentPic(
  tpl: WaTemplateRecord,
  currentUserId?: string | null,
  currentUserName?: string | null
): boolean {
  if (tpl.id <= 0) return false;
  if (tpl.owner_user_id && currentUserId) {
    return tpl.owner_user_id.toLowerCase() === currentUserId.toLowerCase();
  }
  if (!tpl.owner_user_id && tpl.created_by && currentUserName) {
    return (
      tpl.created_by.toUpperCase() !== "SYSTEM" &&
      tpl.created_by.trim().toLowerCase() === currentUserName.trim().toLowerCase()
    );
  }
  return false;
}

export function isSystemWaTemplate(tpl: WaTemplateRecord): boolean {
  if (tpl.id <= 0) return true;
  if (tpl.owner_user_id) return false;
  return !tpl.created_by || tpl.created_by.toUpperCase() === "SYSTEM";
}

function getLastTemplateStorageKey(userKey: string): string {
  const clean = (userKey || "default").trim().toLowerCase().replace(/\s+/g, "_");
  return `ho:wa_last_template_id_v2:${clean}`;
}

export function readLastUsedWaTemplateId(userKey: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getLastTemplateStorageKey(userKey));
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed !== 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLastUsedWaTemplateId(
  userKey: string,
  templateId: number
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getLastTemplateStorageKey(userKey),
      String(templateId)
    );
  } catch {
    // Abaikan jika storage penuh / mode privat
  }
}

/**
 * Memilih template awal TANPA rekomendasi otomatis:
 * 1) Selalu prioritaskan template TERAKHIR YANG DIPAKAI oleh PIC.
 * 2) Jika belum pernah memilih (atau template lama dihapus), gunakan template pribadi pertama PIC, lalu template pertama yang tersedia.
 */
export function resolveLastUsedWaTemplate(
  templates: WaTemplateRecord[],
  preferredLastId: number | null | undefined,
  currentUserId?: string | null,
  currentUserName?: string | null
): { template: WaTemplateRecord; isLastUsed: boolean } {
  const pool =
    templates.filter((t) => t.is_active).length > 0
      ? templates.filter((t) => t.is_active)
      : DEFAULT_LOCAL_TEMPLATES;

  if (preferredLastId != null) {
    const exact = pool.find((t) => t.id === preferredLastId);
    if (exact) {
      return { template: exact, isLastUsed: true };
    }
  }

  const firstOwn = pool.find((t) =>
    isOwnedByCurrentPic(t, currentUserId, currentUserName)
  );
  if (firstOwn) {
    return { template: firstOwn, isLastUsed: false };
  }

  return { template: pool[0], isLastUsed: false };
}

function getOver12HoursCount(ctx: WaContextData): number {
  if (ctx.ticket) {
    const eff = getEffectiveSlaDisplay(ctx.ticket);
    return (eff.isDaySla || ctx.ticket.sla?.startsWith("7.")) &&
      !["selesai", "done", "closed"].includes(
        (ctx.ticket.status || "").toLowerCase()
      )
      ? 1
      : 0;
  }

  let count = 0;
  for (const s of ctx.stores ?? []) {
    for (const t of s.tickets) {
      const done = ["selesai", "done", "closed"].includes(
        (t.status || "").toLowerCase()
      );
      const eff = getEffectiveSlaDisplay(t);
      if (!done && (eff.isDaySla || t.sla?.startsWith("7."))) {
        count += 1;
      }
    }
  }
  if (
    count === 0 &&
    (isDaySlaLabel(ctx.slaTerberat) || ctx.slaTerberat?.startsWith("7.")) &&
    (ctx.totalPending ?? 0) > 0
  ) {
    return 1;
  }
  return count;
}

export function renderWaTemplate(
  templateText: string,
  ctx: WaContextData
): string {
  const stores = ctx.stores ?? [];
  const allTickets = ctx.ticket
    ? [ctx.ticket]
    : stores.flatMap((s) => s.tickets);

  const pendingTickets = allTickets.filter(
    (t) => !["selesai", "done", "closed"].includes((t.status || "").toLowerCase())
  );

  const totalToko =
    ctx.totalToko ?? (stores.length > 0 ? stores.length : ctx.kodeToko ? 1 : 0);
  const totalShipment =
    ctx.totalShipment ?? (allTickets.length > 0 ? allTickets.length : 0);
  const totalPending =
    ctx.totalPending ?? (pendingTickets.length > 0 ? pendingTickets.length : 0);
  const totalSelesai =
    ctx.totalSelesai ?? Math.max(0, totalShipment - totalPending);

  const jumlahDs =
    ctx.jumlahDs ?? allTickets.filter((t) => t.tipe === "DS").length;
  const jumlahReg =
    ctx.jumlahReg ?? allTickets.filter((t) => t.tipe === "REG").length;

  const over12Count = getOver12HoursCount(ctx);

  let slaTerberat = ctx.slaTerberat ?? null;
  if (!slaTerberat) {
    let bestDays = 0;
    for (const t of allTickets) {
      const eff = getEffectiveSlaDisplay(t);
      if (eff.isDaySla && (eff.days ?? 1) >= bestDays) {
        bestDays = eff.days ?? 1;
        slaTerberat = eff.label;
      } else if (bestDays === 0 && t.sla && (!slaTerberat || t.sla > slaTerberat)) {
        slaTerberat = t.sla;
      }
    }
  }

  const daftarTokoLines = stores.slice(0, 20).map((s, idx) => {
    const jamSpan =
      s.first_jam || s.last_jam
        ? ` | Jam ${formatJamRange(s.first_jam, s.last_jam)}`
        : "";
    return `${idx + 1}. *${s.kode_toko} - ${s.nama_toko}*: ${s.pending_shipment} pending / ${s.total_shipment} total${s.max_sla ? ` (${s.max_sla})` : ""}${jamSpan}`;
  });
  if (stores.length > 20) {
    daftarTokoLines.push(`... dan ${stores.length - 20} toko lainnya.`);
  }

  const prioritizedTickets = [...pendingTickets, ...allTickets.filter((t) => pendingTickets.indexOf(t) === -1)];
  const uniqueShipments = prioritizedTickets.slice(0, 15);
  const daftarShipmentLines = uniqueShipments.map((t, idx) => {
    const jamSpan = formatJamRange(t.first_jam, t.last_jam, t.jam);
    const eff = getEffectiveSlaDisplay(t);
    return `${idx + 1}. \`${t.shipment}\` (${t.tipe}) — ${t.kode_toko ?? "-"} ${t.nama_toko ?? ""} | ${eff.label} | Jam ${jamSpan}`;
  });
  if (prioritizedTickets.length > 15) {
    daftarShipmentLines.push(
      `... dan ${prioritizedTickets.length - 15} shipment lainnya.`
    );
  }

  const catatanPrioritas =
    over12Count > 0
      ? `⚠️ *Mohon prioritas utama* karena terdapat ${over12Count} pesanan yang sudah melewati SLA > 12 Jam.`
      : "Mohon bantu monitoring agar pesanan selesai tepat waktu.";

  const mainTicket = ctx.ticket ?? allTickets[0] ?? null;
  const jamNowColon = formatJamColon(getCurrentHourWIB());
  const tarikanColon = ctx.tarikanTerbaru
    ? `${formatJamColon(ctx.tarikanTerbaru)} WIB`
    : jamNowColon;

  const resolvedStoreCode =
    ctx.kodeToko || stores[0]?.kode_toko || mainTicket?.kode_toko || "-";
  const tempadBaseUrl = getTempadBaseUrl();
  const linkTempadAc = buildTempadSupervisorUrl("AC", ctx.namaAc, tempadBaseUrl);
  const linkTempadAm = buildTempadSupervisorUrl("AM", ctx.namaAm, tempadBaseUrl);
  const linkTempadToko = buildTempadTokoPortalUrl(tempadBaseUrl);
  const linkTempad =
    ctx.mode === "ac"
      ? linkTempadAc || tempadBaseUrl
      : linkTempadToko || linkTempadAc || tempadBaseUrl;

  const vars: Record<string, string> = {
    sapaan: getAutoSapaanWIB(),
    tanggal: formatTanggalIndo(ctx.tanggal || getTodayDateWIB()),
    jam_sekarang: `${jamNowColon} WIB`,
    tarikan_terbaru: tarikanColon,
    nama_ac: ctx.namaAc || "Bapak/Ibu AC",
    no_ac: ctx.noAc || "-",
    nama_am: ctx.namaAm || "-",
    no_am: ctx.noAm || "-",
    cabang: ctx.cabang || "-",
    kode_toko: resolvedStoreCode,
    nama_toko: ctx.namaToko || stores[0]?.nama_toko || mainTicket?.nama_toko || "-",
    no_toko: ctx.noToko || stores[0]?.no_toko || "-",
    nama_pic: ctx.namaPanggilan || ctx.picLogin || "Tim SAPA HO",
    nama_panggilan: ctx.namaPanggilan || ctx.picLogin || "Tim SAPA HO",
    no_kantor_pic: ctx.noKantorPic || "-",
    signature_pic:
      ctx.signaturePic ||
      `— ${ctx.namaPanggilan || ctx.picLogin || "Tim Monitoring SAPA HO"}`,
    link_tempad: linkTempad,
    link_tempad_ac: linkTempadAc,
    link_tempad_am: linkTempadAm,
    link_tempad_toko: linkTempadToko,
    total_toko: totalToko.toLocaleString("id-ID"),
    total_shipment: totalShipment.toLocaleString("id-ID"),
    total_pending: totalPending.toLocaleString("id-ID"),
    total_selesai: totalSelesai.toLocaleString("id-ID"),
    jumlah_ds: jumlahDs.toLocaleString("id-ID"),
    jumlah_reg: jumlahReg.toLocaleString("id-ID"),
    jumlah_lewat_12_jam: over12Count.toLocaleString("id-ID"),
    sla_terberat: slaTerberat || "-",
    catatan_prioritas: catatanPrioritas,
    daftar_toko:
      daftarTokoLines.length > 0
        ? daftarTokoLines.join("\n")
        : "- Tidak ada daftar toko -",
    daftar_shipment:
      daftarShipmentLines.length > 0
        ? daftarShipmentLines.join("\n")
        : "- Tidak ada daftar shipment -",
    shipment: mainTicket?.shipment || "-",
    tipe: mainTicket?.tipe || "-",
    sla: mainTicket ? getEffectiveSlaDisplay(mainTicket).label : "-",
    day_sla: mainTicket
      ? (() => {
          const eff = getEffectiveSlaDisplay(mainTicket);
          return eff.isDaySla ? eff.label : "";
        })()
      : "",
    jam_muncul: mainTicket
      ? formatJamRange(mainTicket.first_jam, mainTicket.last_jam, mainTicket.jam)
      : "-",
    status_pusat: mainTicket?.status_order_pusat || "-",
    status_pic: mainTicket?.status || "Belum",
    kendala: mainTicket?.kendala || "Belum ada catatan kendala",
    nama_konsumen: mainTicket?.nama_konsumen || "-",
    payment: mainTicket?.payment || "-",
    ...(ctx.customVars ?? {}),
  };

  return templateText
    .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
      return vars[key] ?? "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
