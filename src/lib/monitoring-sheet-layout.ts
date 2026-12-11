export type HoSheetColumnId =
  | "tanggal"
  | "kode_toko"
  | "nama_toko"
  | "shipment"
  | "nama_konsumen"
  | "cabang"
  | "region"
  | "tipe"
  | "jam"
  | "sla"
  | "nama_ac"
  | "nama_am"
  | "pic"
  | "status"
  | "grouping"
  | "kendala"
  | "kondisi_motor"
  | "jumlah_personil"
  | "status_konfirmasi_toko"
  | "input_pusat_bantuan"
  | "kategori_pusat_bantuan"
  | "input_admin_tools"
  | "gli"
  | "status_order_pusat"
  | "ship_date"
  | "order_type"
  | "updated_by"
  | "aksi";

export type HoSheetDensity = "compact" | "normal" | "comfortable";

export interface HoSheetColumnDef {
  id: HoSheetColumnId;
  label: string;
  shortLabel: string;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  defaultVisible: boolean;
  sortable: boolean;
  editable: boolean;
  align?: "left" | "center";
  group: "Identitas" | "Operasional" | "Input PIC" | "Lainnya";
}

export const HO_SHEET_COLUMNS: HoSheetColumnDef[] = [
  {
    id: "kode_toko",
    label: "Kode Toko",
    shortLabel: "Kode",
    defaultWidth: 112,
    minWidth: 82,
    maxWidth: 200,
    defaultVisible: true,
    sortable: true,
    editable: false,
    group: "Identitas",
  },
  {
    id: "nama_toko",
    label: "Nama Toko",
    shortLabel: "Toko",
    defaultWidth: 175,
    minWidth: 115,
    maxWidth: 340,
    defaultVisible: true,
    sortable: true,
    editable: false,
    group: "Identitas",
  },
  {
    id: "shipment",
    label: "No. Shipment",
    shortLabel: "Shipment",
    defaultWidth: 176,
    minWidth: 135,
    maxWidth: 280,
    defaultVisible: true,
    sortable: true,
    editable: false,
    group: "Identitas",
  },
  {
    id: "nama_konsumen",
    label: "Nama Konsumen",
    shortLabel: "Konsumen",
    defaultWidth: 150,
    minWidth: 100,
    maxWidth: 300,
    defaultVisible: true,
    sortable: true,
    editable: false,
    group: "Identitas",
  },
  {
    id: "cabang",
    label: "Branch / Cabang",
    shortLabel: "Branch",
    defaultWidth: 132,
    minWidth: 92,
    maxWidth: 240,
    defaultVisible: true,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "tipe",
    label: "Tipe",
    shortLabel: "Tipe",
    defaultWidth: 70,
    minWidth: 58,
    maxWidth: 110,
    defaultVisible: true,
    sortable: true,
    editable: false,
    align: "center",
    group: "Operasional",
  },
  {
    id: "jam",
    label: "Jam Tarikan",
    shortLabel: "Jam",
    defaultWidth: 108,
    minWidth: 80,
    maxWidth: 170,
    defaultVisible: true,
    sortable: true,
    editable: false,
    align: "center",
    group: "Operasional",
  },
  {
    id: "sla",
    label: "SLA",
    shortLabel: "SLA",
    defaultWidth: 122,
    minWidth: 92,
    maxWidth: 200,
    defaultVisible: true,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "nama_ac",
    label: "Nama AC",
    shortLabel: "AC",
    defaultWidth: 156,
    minWidth: 105,
    maxWidth: 280,
    defaultVisible: true,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "pic",
    label: "PIC HO",
    shortLabel: "PIC",
    defaultWidth: 114,
    minWidth: 84,
    maxWidth: 200,
    defaultVisible: true,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "status",
    label: "Status Penanganan",
    shortLabel: "Status",
    defaultWidth: 176,
    minWidth: 132,
    maxWidth: 280,
    defaultVisible: true,
    sortable: true,
    editable: true,
    group: "Input PIC",
  },
  {
    id: "grouping",
    label: "Grouping / Alasan",
    shortLabel: "Grouping",
    defaultWidth: 185,
    minWidth: 130,
    maxWidth: 320,
    defaultVisible: true,
    sortable: true,
    editable: true,
    group: "Input PIC",
  },
  {
    id: "kendala",
    label: "Kendala / Deskripsi",
    shortLabel: "Kendala",
    defaultWidth: 245,
    minWidth: 150,
    maxWidth: 520,
    defaultVisible: true,
    sortable: true,
    editable: true,
    group: "Input PIC",
  },
  {
    id: "aksi",
    label: "Aksi",
    shortLabel: "Aksi",
    defaultWidth: 148,
    minWidth: 124,
    maxWidth: 210,
    defaultVisible: true,
    sortable: false,
    editable: true,
    align: "center",
    group: "Input PIC",
  },
  // Kolom tambahan (bisa diaktifkan suka-suka oleh tiap PIC/Anak Magang)
  {
    id: "tanggal",
    label: "Tanggal",
    shortLabel: "Tgl",
    defaultWidth: 108,
    minWidth: 92,
    maxWidth: 150,
    defaultVisible: false,
    sortable: true,
    editable: false,
    align: "center",
    group: "Identitas",
  },
  {
    id: "region",
    label: "Regional",
    shortLabel: "Reg",
    defaultWidth: 116,
    minWidth: 84,
    maxWidth: 210,
    defaultVisible: false,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "nama_am",
    label: "Nama AM",
    shortLabel: "AM",
    defaultWidth: 156,
    minWidth: 105,
    maxWidth: 280,
    defaultVisible: false,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "ship_date",
    label: "Jadwal Kirim",
    shortLabel: "Ship Date",
    defaultWidth: 120,
    minWidth: 92,
    maxWidth: 190,
    defaultVisible: false,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "order_type",
    label: "Order Type",
    shortLabel: "Order Type",
    defaultWidth: 122,
    minWidth: 92,
    maxWidth: 210,
    defaultVisible: false,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "status_order_pusat",
    label: "Status Pusat",
    shortLabel: "Pusat",
    defaultWidth: 146,
    minWidth: 105,
    maxWidth: 260,
    defaultVisible: false,
    sortable: true,
    editable: false,
    group: "Operasional",
  },
  {
    id: "kondisi_motor",
    label: "Kondisi Motor",
    shortLabel: "Motor",
    defaultWidth: 158,
    minWidth: 115,
    maxWidth: 250,
    defaultVisible: false,
    sortable: true,
    editable: true,
    group: "Input PIC",
  },
  {
    id: "jumlah_personil",
    label: "Personil",
    shortLabel: "Org",
    defaultWidth: 82,
    minWidth: 68,
    maxWidth: 130,
    defaultVisible: false,
    sortable: true,
    editable: true,
    align: "center",
    group: "Input PIC",
  },
  {
    id: "status_konfirmasi_toko",
    label: "Konfirmasi Toko",
    shortLabel: "Konfirmasi",
    defaultWidth: 175,
    minWidth: 125,
    maxWidth: 280,
    defaultVisible: false,
    sortable: false,
    editable: true,
    group: "Input PIC",
  },
  {
    id: "input_pusat_bantuan",
    label: "Input Pusat Bantuan",
    shortLabel: "Pusat Bant.",
    defaultWidth: 165,
    minWidth: 120,
    maxWidth: 260,
    defaultVisible: false,
    sortable: false,
    editable: true,
    group: "Input PIC",
  },
  {
    id: "kategori_pusat_bantuan",
    label: "Kategori Pusat Bantuan",
    shortLabel: "Kat. PB",
    defaultWidth: 175,
    minWidth: 125,
    maxWidth: 280,
    defaultVisible: false,
    sortable: false,
    editable: true,
    group: "Input PIC",
  },
  {
    id: "input_admin_tools",
    label: "Admin Tools",
    shortLabel: "Adm Tools",
    defaultWidth: 155,
    minWidth: 115,
    maxWidth: 250,
    defaultVisible: false,
    sortable: false,
    editable: true,
    group: "Input PIC",
  },
  {
    id: "gli",
    label: "GLI",
    shortLabel: "GLI",
    defaultWidth: 64,
    minWidth: 54,
    maxWidth: 96,
    defaultVisible: false,
    sortable: false,
    editable: true,
    align: "center",
    group: "Input PIC",
  },
  {
    id: "updated_by",
    label: "Update Oleh",
    shortLabel: "Updated By",
    defaultWidth: 156,
    minWidth: 110,
    maxWidth: 260,
    defaultVisible: false,
    sortable: true,
    editable: false,
    group: "Lainnya",
  },
];

export const HO_SHEET_COLUMN_MAP: Record<HoSheetColumnId, HoSheetColumnDef> =
  Object.fromEntries(HO_SHEET_COLUMNS.map((c) => [c.id, c])) as Record<
    HoSheetColumnId,
    HoSheetColumnDef
  >;

export interface HoSheetLayoutPrefs {
  order: HoSheetColumnId[];
  hidden: HoSheetColumnId[];
  widths: Partial<Record<HoSheetColumnId, number>>;
  freezeCount: 0 | 1 | 2 | 3;
  density: HoSheetDensity;
  wrapText: boolean;
}

export const DEFAULT_HO_SHEET_LAYOUT: HoSheetLayoutPrefs = {
  order: HO_SHEET_COLUMNS.map((c) => c.id),
  hidden: HO_SHEET_COLUMNS.filter((c) => !c.defaultVisible).map((c) => c.id),
  widths: {},
  freezeCount: 2,
  density: "normal",
  wrapText: false,
};

export function normalizeHoSheetLayout(
  raw: unknown
): HoSheetLayoutPrefs {
  if (!raw || typeof raw !== "object") return DEFAULT_HO_SHEET_LAYOUT;
  const parsed = raw as Partial<HoSheetLayoutPrefs>;
  const validIds = new Set<HoSheetColumnId>(HO_SHEET_COLUMNS.map((c) => c.id));

  const order: HoSheetColumnId[] = [];
  if (Array.isArray(parsed.order)) {
    for (const id of parsed.order) {
      if (
        validIds.has(id as HoSheetColumnId) &&
        !order.includes(id as HoSheetColumnId)
      ) {
        order.push(id as HoSheetColumnId);
      }
    }
  }
  for (const c of HO_SHEET_COLUMNS) {
    if (!order.includes(c.id)) order.push(c.id);
  }

  const hidden: HoSheetColumnId[] = Array.isArray(parsed.hidden)
    ? parsed.hidden.filter((id): id is HoSheetColumnId =>
        validIds.has(id as HoSheetColumnId)
      )
    : DEFAULT_HO_SHEET_LAYOUT.hidden;

  const widths: Partial<Record<HoSheetColumnId, number>> = {};
  if (parsed.widths && typeof parsed.widths === "object") {
    for (const c of HO_SHEET_COLUMNS) {
      const w = parsed.widths[c.id];
      if (typeof w === "number" && Number.isFinite(w)) {
        widths[c.id] = Math.max(c.minWidth, Math.min(c.maxWidth, Math.round(w)));
      }
    }
  }

  const freezeCount: 0 | 1 | 2 | 3 =
    parsed.freezeCount === 0 ||
    parsed.freezeCount === 1 ||
    parsed.freezeCount === 2 ||
    parsed.freezeCount === 3
      ? parsed.freezeCount
      : DEFAULT_HO_SHEET_LAYOUT.freezeCount;

  const density: HoSheetDensity =
    parsed.density === "compact" ||
    parsed.density === "normal" ||
    parsed.density === "comfortable"
      ? parsed.density
      : DEFAULT_HO_SHEET_LAYOUT.density;

  return {
    order,
    hidden,
    widths,
    freezeCount,
    density,
    wrapText: Boolean(parsed.wrapText),
  };
}

function getStorageKey(userId?: string): string {
  return `ho:monitoring_sheet_layout_v1:${userId || "default"}`;
}

export function readLocalHoSheetLayout(
  userId?: string,
  profileLayout?: Record<string, unknown> | null
): HoSheetLayoutPrefs {
  if (profileLayout && typeof profileLayout === "object") {
    return normalizeHoSheetLayout(profileLayout);
  }
  if (typeof window === "undefined") return DEFAULT_HO_SHEET_LAYOUT;
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return DEFAULT_HO_SHEET_LAYOUT;
    return normalizeHoSheetLayout(JSON.parse(raw));
  } catch {
    return DEFAULT_HO_SHEET_LAYOUT;
  }
}

export function saveLocalHoSheetLayout(
  prefs: HoSheetLayoutPrefs,
  userId?: string
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(prefs));
  } catch {
    // Abaikan jika storage diblokir
  }
}

export function getHoColumnWidth(
  colId: HoSheetColumnId,
  prefs: HoSheetLayoutPrefs
): number {
  return prefs.widths[colId] ?? HO_SHEET_COLUMN_MAP[colId].defaultWidth;
}

export function columnIndexToLetter(index: number): string {
  let n = index;
  let out = "";
  while (n >= 0) {
    out = String.fromCharCode((n % 26) + 65) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}
