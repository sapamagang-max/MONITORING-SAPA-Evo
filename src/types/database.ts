export type UserRole = "pic" | "super_admin";

export interface PicCustomSetting {
  key: string;
  label: string;
  value: string;
}

export interface PicPreferences {
  wa_signature?: string;
  wa_auto_send?: boolean;
  default_monitoring_view?: "ac" | "store" | "shipment";
  default_page_size?: 25 | 50;
  auto_filter_my_pic?: boolean;
  custom_settings?: PicCustomSetting[];
}

export interface UserPic {
  id: string;
  nama: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  nama_panggilan?: string | null;
  no_kantor?: string | null;
  jam_shift?: string | null;
  catatan_pribadi?: string | null;
  preferensi?: PicPreferences | null;
  updated_at?: string | null;
}

export interface PicBranchAssignment {
  cabang: string;
  region: string | null;
  koordinator: string | null;
}

export interface PicProfileDetail extends UserPic {
  preferensi: PicPreferences;
  regions: string[];
  branches: PicBranchAssignment[];
}

export interface MasterCabangPic {
  id: number;
  cabang: string;
  region: string | null;
  koordinator: string | null;
  pic_utama?: string | null;
  pic_default: string | null;
}

export interface MasterToko {
  kode_toko: string;
  nama_toko: string;
  no_toko?: string | null;
  cabang: string | null;
  tipe_toko: "DS" | "REG" | null;
  nama_ac: string | null;
  no_ac: string | null;
  nama_am: string | null;
  no_am: string | null;
  updated_at?: string;
}

export type DropdownKategori =
  | "status"
  | "kondisi_motor"
  | "grouping"
  | "status_konfirmasi"
  | "input_pusat_bantuan"
  | "kategori_pusat_bantuan"
  | "input_admin_tools"
  | "alasan_req_batal"
  | "alasan_pembatalan";

export interface DropdownOption {
  id: number;
  kategori: DropdownKategori | string;
  label: string;
  urutan: number;
  is_active: boolean;
}

export type TicketTipe = "DS" | "REG";

export interface MonitoringTicket {
  id: number;
  tanggal: string;
  jam: string;
  tipe: TicketTipe;
  shipment: string;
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
  pic: string | null;
  status: string;
  kondisi_motor: string | null;
  jumlah_personil: number | null;
  nama_pejabat: string | null;
  kendala: string | null;
  grouping: string | null;
  status_konfirmasi_toko: string | null;
  input_pusat_bantuan: string | null;
  kategori_pusat_bantuan: string | null;
  input_admin_tools: string | null;
  gli: boolean;
  updated_by: string | null;
  updated_at: string;
  // Metadata riwayat kemunculan jam tarikan per shipment pada tanggal tersebut
  first_jam?: string | null;
  last_jam?: string | null;
  jam_count?: number;
  jam_history?: string[];
  latest_pull_jam?: string | null;
  is_in_latest_pull?: boolean;
}

export interface PicRecapItem {
  pic: string;
  total_tiket: number;
  pending_tiket: number;
  selesai_tiket: number;
}
