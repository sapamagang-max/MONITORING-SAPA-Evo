import * as XLSX from "xlsx";
import type { FriendlyError } from "@/lib/error-messages";

export interface ParsedTicketRow {
  shipment: string;
  tipe: "DS" | "REG";
  kode_toko: string | null;
  nama_toko: string | null;
  cabang: string | null;
  region: string | null;
  nama_konsumen: string | null;
  payment: string | null;
  status_order_pusat: string | null;
  order_type: string | null;
  ship_date: string | null;
  ship_hour: string | null;
  sla: string | null;
  nama_ac: string | null;
  no_ac: string | null;
  nama_am: string | null;
  no_am: string | null;
  pod_ac: string | null;
  apv_am: string | null;
}

export interface ParsedContactRow {
  kode_toko: string;
  nama_toko: string;
  no_toko: string | null;
  nama_am: string | null;
  no_am: string | null;
  nama_ac: string | null;
  no_ac: string | null;
}

export interface TicketParseResult {
  ok: true;
  rows: ParsedTicketRow[];
  totalRawRows: number;
  skippedEmptyShipment: number;
  duplicateInFile: number;
  dsCount: number;
  regCount: number;
  detectedHeaders: string[];
  branchCounts: Array<{ cabang: string; count: number }>;
  uniqueStoreCodesCount: number;
}

export function detectTipeFromStoreName(
  storeName: string | null | undefined
): "DS" | "REG" {
  if (!storeName) return "REG";
  return /^DS(?:\s|[-._]|$)/i.test(storeName.trim()) ? "DS" : "REG";
}

export interface ContactParseResult {
  ok: true;
  rows: ParsedContactRow[];
  totalRawRows: number;
  skippedInvalid: number;
  duplicateInFile: number;
  detectedHeaders: string[];
}

export interface ParseFailureResult {
  ok: false;
  error: FriendlyError;
}

function normalizeHeader(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function cleanText(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).replace(/^\uFEFF/, "").trim();
  return s.length > 0 ? s : null;
}

export function normalizePhoneNumber(val: unknown): string | null {
  const raw = cleanText(val);
  if (!raw) return null;

  const digits = raw.replace(/\D/g, "");
  if (!digits || digits === "0" || digits.length < 6) {
    return null;
  }

  if (digits.startsWith("62")) {
    return `0${digits.slice(2)}`;
  }

  if (digits.startsWith("8")) {
    return `0${digits}`;
  }

  return digits;
}

function readSheetRows(buffer: ArrayBuffer): {
  headers: string[];
  rawRows: Array<Record<string, unknown>>;
} {
  const workbook = XLSX.read(buffer, { type: "array", raw: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("File tidak memiliki sheet/lembar data.");
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });

  if (rawRows.length === 0) {
    return { headers: [], rawRows: [] };
  }

  const headers = Object.keys(rawRows[0]).map((h) => h.replace(/^\uFEFF/, "").trim());
  return { headers, rawRows };
}

function buildNormalizedRow(
  row: Record<string, unknown>
): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    mapped[normalizeHeader(key)] = value;
  }
  return mapped;
}

function pickValue(
  row: Record<string, unknown>,
  candidates: string[]
): string | null {
  for (const key of candidates) {
    const val = cleanText(row[key]);
    if (val !== null) return val;
  }
  return null;
}

export async function parseTicketsFile(
  file: File
): Promise<TicketParseResult | ParseFailureResult> {
  try {
    const buffer = await file.arrayBuffer();
    const { headers, rawRows } = readSheetRows(buffer);

    if (rawRows.length === 0) {
      return {
        ok: false,
        error: {
          title: "File Kosong / Tidak Ada Baris Data",
          reason: `File "${file.name}" berhasil dibaca, tetapi tidak ditemukan satu pun baris pesanan di dalamnya.`,
          action:
            "Pastikan Anda meng-upload file hasil export terbaru yang memiliki judul kolom dan minimal 1 baris pesanan.",
        },
      };
    }

    const normalizedHeaderSet = new Set(headers.map(normalizeHeader));

    // Deteksi jika user tidak sengaja memasukkan file Kontak AC/AM Bulanan
    const looksLikeContactFile =
      !normalizedHeaderSet.has("shipment_id") &&
      !normalizedHeaderSet.has("shipment") &&
      (normalizedHeaderSet.has("cug_toko") ||
        normalizedHeaderSet.has("cug_ac") ||
        normalizedHeaderSet.has("cug_am"));

    if (looksLikeContactFile) {
      return {
        ok: false,
        error: {
          title: "Salah Pilih Jenis File",
          reason: `File "${file.name}" adalah file Data Kontak AC & AM Bulanan (memiliki kolom Cug Toko/AM/AC), bukan file Export Pesanan Pusat.`,
          action:
            "Pindahkan ke tab 'Update Kontak AC & AM Bulanan' untuk meng-upload file ini, atau pilih file Export Pesanan Pusat (yang memiliki kolom shipment_id).",
        },
      };
    }

    const hasShipmentCol =
      normalizedHeaderSet.has("shipment_id") ||
      normalizedHeaderSet.has("shipment") ||
      normalizedHeaderSet.has("no_shipment");

    if (!hasShipmentCol) {
      return {
        ok: false,
        error: {
          title: "Kolom Nomor Shipment Tidak Ditemukan",
          reason: `Sistem tidak menemukan kolom "shipment_id" atau "shipment" di file "${file.name}". Kolom yang terbaca: ${headers.slice(0, 8).join(", ")}${headers.length > 8 ? ", ..." : ""}.`,
          action:
            "Pastikan Anda meng-upload file CSV/Excel asli hasil tarikan Dashboard SAPA Pusat dan baris pertama adalah judul kolom.",
        },
      };
    }

    const dedupMap = new Map<string, ParsedTicketRow>();
    const branchCounter = new Map<string, number>();
    const storeCodeSet = new Set<string>();
    let skippedEmptyShipment = 0;
    let duplicateInFile = 0;

    for (const raw of rawRows) {
      const nRow = buildNormalizedRow(raw);
      const shipment = pickValue(nRow, [
        "shipment_id",
        "shipment",
        "no_shipment",
      ]);

      if (!shipment) {
        skippedEmptyShipment += 1;
        continue;
      }

      const kodeToko =
        pickValue(nRow, [
          "store_code",
          "kode_toko",
          "store",
          "kd_toko",
        ])?.toUpperCase() ?? null;

      if (kodeToko) {
        storeCodeSet.add(kodeToko);
      }

      const namaToko = pickValue(nRow, ["store_name", "nama_toko"]);
      const tipe = detectTipeFromStoreName(namaToko);
      const dedupKey = `${tipe}::${shipment}`;

      if (dedupMap.has(dedupKey)) {
        duplicateInFile += 1;
      }

      const cabang =
        pickValue(nRow, ["branch", "cabang", "dc"])?.toUpperCase() ?? null;

      const parsedRow: ParsedTicketRow = {
        shipment,
        tipe,
        kode_toko: kodeToko,
        nama_toko: namaToko,
        cabang,
        region: pickValue(nRow, ["regional", "region"]),
        nama_konsumen: pickValue(nRow, [
          "customer_name",
          "nama_konsumen",
          "konsumen",
        ]),
        payment: pickValue(nRow, ["payment", "metode_pembayaran"]),
        status_order_pusat: pickValue(nRow, [
          "status",
          "status_order",
          "status_pusat",
        ]),
        order_type: pickValue(nRow, ["order_type", "tipe_order"]),
        ship_date: pickValue(nRow, ["ship_date"]),
        ship_hour: pickValue(nRow, ["ship_hour"]),
        sla: pickValue(nRow, ["sla_category", "sla"]),
        nama_ac: pickValue(nRow, ["ac_name", "nama_ac"]),
        no_ac: normalizePhoneNumber(pickValue(nRow, ["no_ac", "cug_ac"])),
        nama_am: pickValue(nRow, ["am_name", "nama_am"]),
        no_am: normalizePhoneNumber(pickValue(nRow, ["no_am", "cug_am"])),
        pod_ac: pickValue(nRow, ["pod_ac"]),
        apv_am: pickValue(nRow, ["apv_am"]),
      };

      dedupMap.set(dedupKey, parsedRow);
    }

    let dsCount = 0;
    let regCount = 0;
    for (const row of dedupMap.values()) {
      if (row.tipe === "DS") dsCount += 1;
      else regCount += 1;
      const key = row.cabang ?? "(Tanpa Cabang)";
      branchCounter.set(key, (branchCounter.get(key) ?? 0) + 1);
    }

    const branchCounts = Array.from(branchCounter.entries())
      .map(([cabang, count]) => ({ cabang, count }))
      .sort((a, b) => b.count - a.count);

    return {
      ok: true,
      rows: Array.from(dedupMap.values()),
      totalRawRows: rawRows.length,
      skippedEmptyShipment,
      duplicateInFile,
      dsCount,
      regCount,
      detectedHeaders: headers,
      branchCounts,
      uniqueStoreCodesCount: storeCodeSet.size,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: {
        title: "File Tidak Dapat Dibaca",
        reason: `Gagal membaca isi file "${file.name}". Detail: ${msg}`,
        action:
          "Pastikan file berformat .csv atau .xlsx yang tidak rusak dan tidak sedang terkunci/dipassword.",
      },
    };
  }
}

export async function parseContactsFile(
  file: File
): Promise<ContactParseResult | ParseFailureResult> {
  try {
    const buffer = await file.arrayBuffer();
    const { headers, rawRows } = readSheetRows(buffer);

    if (rawRows.length === 0) {
      return {
        ok: false,
        error: {
          title: "File Kontak Kosong",
          reason: `File "${file.name}" tidak memiliki baris data toko.`,
          action:
            "Pastikan file kontak AC & AM memiliki header kolom dan data toko.",
        },
      };
    }

    const normalizedHeaderSet = new Set(headers.map(normalizeHeader));

    if (
      normalizedHeaderSet.has("shipment_id") ||
      normalizedHeaderSet.has("shipment")
    ) {
      return {
        ok: false,
        error: {
          title: "Salah Pilih Jenis File",
          reason: `File "${file.name}" adalah file Export Pesanan Pusat (memiliki kolom shipment_id), bukan file Kontak AC & AM Bulanan.`,
          action:
            "Gunakan tab 'Upload Pesanan Per Jam (DS / REG)' untuk meng-upload file pesanan tersebut.",
        },
      };
    }

    const hasStoreCol =
      normalizedHeaderSet.has("store") ||
      normalizedHeaderSet.has("store_code") ||
      normalizedHeaderSet.has("kode_toko");

    const hasStoreNameCol =
      normalizedHeaderSet.has("store_name") ||
      normalizedHeaderSet.has("nama_toko");

    if (!hasStoreCol || !hasStoreNameCol) {
      return {
        ok: false,
        error: {
          title: "Format Kolom Kontak Toko Tidak Sesuai",
          reason: `Sistem membutuhkan kolom "Store" (kode toko) dan "Store Name" (nama toko). Kolom yang terbaca di file Anda: ${headers.join(", ")}.`,
          action:
            "Pastikan format file sama seperti contoh DataKontakAC&AM (memiliki kolom Store, Store Name, Cug Toko, AM Name, Cug AM, AC name, Cug AC).",
        },
      };
    }

    const dedupMap = new Map<string, ParsedContactRow>();
    let skippedInvalid = 0;
    let duplicateInFile = 0;

    for (const raw of rawRows) {
      const nRow = buildNormalizedRow(raw);
      const kodeToko = pickValue(nRow, [
        "store",
        "store_code",
        "kode_toko",
        "kd_toko",
      ])?.toUpperCase();
      const namaToko = pickValue(nRow, ["store_name", "nama_toko"]);

      if (!kodeToko || !namaToko) {
        skippedInvalid += 1;
        continue;
      }

      if (dedupMap.has(kodeToko)) {
        duplicateInFile += 1;
      }

      dedupMap.set(kodeToko, {
        kode_toko: kodeToko,
        nama_toko: namaToko,
        no_toko: normalizePhoneNumber(pickValue(nRow, ["cug_toko", "no_toko"])),
        nama_am: pickValue(nRow, ["am_name", "nama_am"]),
        no_am: normalizePhoneNumber(pickValue(nRow, ["cug_am", "no_am"])),
        nama_ac: pickValue(nRow, ["ac_name", "nama_ac"]),
        no_ac: normalizePhoneNumber(pickValue(nRow, ["cug_ac", "no_ac"])),
      });
    }

    return {
      ok: true,
      rows: Array.from(dedupMap.values()),
      totalRawRows: rawRows.length,
      skippedInvalid,
      duplicateInFile,
      detectedHeaders: headers,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: {
        title: "File Kontak Tidak Dapat Dibaca",
        reason: `Gagal membaca file "${file.name}". Detail: ${msg}`,
        action:
          "Pastikan file berformat .csv atau .xlsx yang valid dan tidak rusak.",
      },
    };
  }
}
