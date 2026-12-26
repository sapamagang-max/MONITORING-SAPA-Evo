export type UserRole = "pic" | "super_admin" | "executive";

export interface PicCustomSetting {
  key: string;
  label: string;
  value: string;
}

export interface PicPreferences {
  wa_signature?: string;
  wa_auto_send?: boolean;
  default_monitoring_view?: "ac" | "store" | "shipment";
  default_page_size?: 25 | 50 | 100;
  auto_filter_my_pic?: boolean;
  custom_settings?: PicCustomSetting[];
  monitoring_sheet_layout?: Record<string, unknown> | null;
}

export interface FacetCountItem {
  value: string;
  count: number;
}

export interface MonitoringFacets {
  regions: string[];
  branches: string[];
  ams: string[];
  acs: string[];
  shipDates: string[];
  orderTypes: string[];
  statusOrderPusat: string[];
  jams: string[];
  statuses: string[];
  pics: string[];
  regionCounts?: FacetCountItem[];
  branchCounts?: FacetCountItem[];
  amCounts?: FacetCountItem[];
  acCounts?: FacetCountItem[];
  shipDateCounts?: FacetCountItem[];
  orderTypeCounts?: FacetCountItem[];
  statusPusatCounts?: FacetCountItem[];
  jamCounts?: FacetCountItem[];
  slaCounts?: FacetCountItem[];
  statusCounts?: FacetCountItem[];
  picCounts?: FacetCountItem[];
  tipeCounts?: FacetCountItem[];
  sourceCounts?: FacetCountItem[];
  totalUnfilteredRows?: number;
  totalFilteredRows?: number;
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
  day_sla?: number | null;
  order_date?: string | null;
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
  auto_resolved_missing_pull?: boolean;
}

export interface PicRecapItem {
  pic: string;
  total_tiket: number;
  pending_tiket: number;
  selesai_tiket: number;
}

export interface SessionUser {
  userId: string;
  nama: string;
  role: UserRole;
}

export interface QuickPicProfile {
  id: string;
  nama: string;
  role: UserRole;
  nama_panggilan: string | null;
  no_kantor: string | null;
  jam_shift: string | null;
  preferensi: PicPreferences;
}

export interface PicBranchItem {
  cabang: string;
  region: string | null;
  totalToko: number;
  dsToko: number;
  regToko: number;
}

export interface PicSlaBreakdownItem {
  sla: string;
  pendingCount: number;
}

export type SpecialRequestKind =
  | "REQ_BATAL"
  | "TIDAK_BISA_POD"
  | "AKAN_DIKIRIM"
  | "SELESAI_KIRIM"
  | "DC_BELUM"
  | "LAINNYA";

export type WorkflowTriggerKey = SpecialRequestKind;
export type WorkflowBadgeTone =
  | "purple"
  | "emerald"
  | "red"
  | "blue"
  | "amber"
  | "orange"
  | "teal"
  | "pink"
  | "indigo"
  | "zinc";

export interface WorkflowNode {
  id: string;
  triggerKey: WorkflowTriggerKey;
  actionLabel: string;
  nextStatus: string;
  nextGrouping: string | null;
  badgeTone: WorkflowBadgeTone;
  marksProcessed: boolean;
  urutan: number;
  posX: number;
  posY: number;
  isActive: boolean;
}

export interface TempadActivityEvent {
  type: "tempad_activity";
  id: string;
  actorRole: "TOKO" | "AC" | "AM" | string;
  actorName: string;
  kodeToko: string | null;
  namaToko: string | null;
  namaAc: string | null;
  namaAm: string | null;
  cabang: string | null;
  tanggal: string;
  updatedCount: number;
  shipments: string[];
  grouping: string | null;
  requestKind: "REQ_BATAL" | "TIDAK_BISA_POD" | null;
  isSpecialRequest: boolean;
  ts: string;
}

export interface SpecialRequestSummary {
  reqBatalPending: number;
  reqBatalDone: number;
  reqBatalTotal: number;
  tidakPodPending: number;
  tidakPodDone: number;
  tidakPodTotal: number;
  otherAcPending?: number;
  otherAcDone?: number;
  otherAcTotal?: number;
  totalPending: number;
  totalAll: number;
  tokoReqBatalCount?: number;
  tokoReqPodCount?: number;
}

export interface TicketProofMeta {
  hasImage: boolean;
  approvedWithoutImage: boolean;
  approvedBy: string | null;
  driveFileId: string | null;
  driveFileName: string | null;
  driveWebViewLink: string | null;
  imageProxyUrl: string | null;
  drivePrimaryPath: string | null;
  driveShortcutPaths: string[];
  imageSizeBytes: number | null;
  updatedAt: string | null;
}

export interface SpecialRequestItem {
  id: number;
  tanggal: string;
  is_yesterday: boolean;
  jam: string;
  tipe: TicketTipe;
  shipment: string;
  kode_toko: string | null;
  nama_toko: string | null;
  cabang: string | null;
  nama_konsumen: string | null;
  sla: string | null;
  day_sla?: number | null;
  nama_ac: string | null;
  no_ac?: string | null;
  nama_am: string | null;
  no_am?: string | null;
  pic: string | null;
  status: string;
  grouping: string | null;
  kendala: string | null;
  clean_kendala: string;
  ac_sub_category?: string | null;
  updated_by: string | null;
  updated_at: string;
  request_kind: SpecialRequestKind;
  is_processed: boolean;
  expected_done_status: string;
  source_kind: "TOKO" | "AC" | "AM" | "HO" | "NONE";
  proof?: TicketProofMeta | null;
}

export type TokoReportKind = "BATAL" | "POD";

export interface TokoPendingReportSummary {
  batalCount: number;
  podCount: number;
  totalCount: number;
  uniqueAcCount: number;
  uniqueTokoCount: number;
}

export interface TokoPendingReportItem {
  id: number;
  tanggal: string;
  is_yesterday: boolean;
  jam: string;
  tipe: TicketTipe;
  shipment: string;
  kode_toko: string | null;
  nama_toko: string | null;
  cabang: string | null;
  nama_konsumen: string | null;
  status_order_pusat: string | null;
  sla: string | null;
  day_sla?: number | null;
  nama_ac: string | null;
  no_ac: string | null;
  nama_am: string | null;
  no_am: string | null;
  no_toko: string | null;
  pic: string | null;
  status: string;
  grouping: string | null;
  kendala: string | null;
  clean_kendala: string;
  toko_sub_category: string | null;
  nama_pejabat: string | null;
  kondisi_motor: string | null;
  jumlah_personil: number | null;
  updated_by: string | null;
  updated_at: string;
  report_kind: TokoReportKind;
}

export interface PicBentoSummary {
  tanggal: string;
  picName: string;
  myTotalTickets: number;
  myPendingTickets: number;
  myDoneTickets: number;
  myDsTickets: number;
  myRegTickets: number;
  myCriticalSlaPending: number;
  mySlaBreakdown: PicSlaBreakdownItem[];
  nationalTotalTickets: number;
  nationalPendingTickets: number;
  myBranches: PicBranchItem[];
  myTotalStores: number;
  specialRequests?: SpecialRequestSummary;
}

export type GroupedDropdownOptions = Record<string, string[]>;

export interface InitialDashboardData {
  tanggal: string;
  tickets: MonitoringTicket[];
  totalCount: number;
  pageSize: number;
  totalPages: number;
  recap: PicRecapItem[];
  dropdowns: GroupedDropdownOptions;
  activePics: string[];
}

export interface AcRecapRow {
  nama_ac: string;
  no_ac: string | null;
  cabang: string;
  pic: string;
  total_toko: number;
  total_shipment: number;
  pending_shipment: number;
  selesai_shipment: number;
  ds_shipment: number;
  reg_shipment: number;
  max_sla: string | null;
  first_jam?: string | null;
  last_jam?: string | null;
}

export interface StoreRecapRow {
  kode_toko: string;
  nama_toko: string;
  cabang: string;
  nama_ac: string;
  no_ac: string | null;
  nama_am: string;
  no_am: string | null;
  pic: string;
  total_shipment: number;
  pending_shipment: number;
  selesai_shipment: number;
  ds_shipment: number;
  reg_shipment: number;
  max_sla: string | null;
  first_jam?: string | null;
  last_jam?: string | null;
}

export interface StoreGroupDetail {
  kode_toko: string;
  nama_toko: string;
  no_toko: string | null;
  nama_ac: string | null;
  no_ac: string | null;
  nama_am: string | null;
  no_am: string | null;
  total_shipment: number;
  pending_shipment: number;
  selesai_shipment: number;
  max_sla: string | null;
  first_jam: string | null;
  last_jam: string | null;
  tickets: MonitoringTicket[];
}

export interface TempadSubmissionLog {
  id: number;
  tanggal: string;
  shipment: string;
  kode_toko: string | null;
  actor_role: "TOKO" | "AC" | "AM" | string;
  actor_name: string | null;
  actor_position: string | null;
  submitted_status: string | null;
  submitted_kondisi_motor: string | null;
  submitted_jumlah_personil: number | null;
  submitted_grouping: string | null;
  submitted_kendala: string | null;
  created_at: string;
}

export interface TodayUploadSchedule {
  tanggal: string;
  pagiPic: string | null;
  pagiKategori: string | null;
  siangPic: string | null;
  siangKategori: string | null;
}

export interface UploadScheduleMember {
  id: string;
  userId: string | null;
  nama: string;
  kategori: "PIC" | "MAGANG" | string;
  activeFrom: string;
  inactiveFrom: string | null;
  isActive: boolean;
  urutan: number;
}

export interface DailyShiftAuditRow {
  tanggal: string;
  dayNum: number;
  dayShort: string;
  isToday: boolean;
  isFuture: boolean;
  isWeekend: boolean;
  pagiPic: string | null;
  pagiKategori: string | null;
  pagiCatatan: string | null;
  pagiStatus: string;
  pagiElapsed: boolean;
  pagiUploadCount: number;
  pagiOtherCount: number;
  pagiJams: string[];
  pagiUploaders: string[];
  pagiRows: number;
  siangPic: string | null;
  siangKategori: string | null;
  siangCatatan: string | null;
  siangStatus: string;
  siangElapsed: boolean;
  siangUploadCount: number;
  siangOtherCount: number;
  siangJams: string[];
  siangUploaders: string[];
  siangRows: number;
  ticketJams: string[];
}

export interface PicComplianceRow {
  nama: string;
  kategori: "PIC" | "MAGANG" | string;
  isActive: boolean;
  activeFrom: string | null;
  inactiveFrom: string | null;
  jadwalPagiBulan: number;
  jadwalSiangBulan: number;
  jadwalTotalBulan: number;
  jadwalElapsed: number;
  terlaksanaCount: number;
  lengkapCount: number;
  minimCount: number;
  kelewatCount: number;
  totalUploadSesuai: number;
  totalUploadBantu: number;
  totalRowsUploaded: number;
  compliancePct: number;
  rating: string;
  ratingLabel: string;
  regionLabel?: string | null;
}

export interface UploadActivityLogItem {
  id: number;
  tanggal: string;
  jam: string;
  shiftCode: "PAGI" | "SIANG" | string;
  uploadedBy: string;
  totalRows: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  dsCount: number;
  regCount: number;
  createdAt: string;
}

export interface UploadSchedulePayload {
  ok: boolean;
  month: string;
  startDate: string;
  endDate: string;
  todayWib: string;
  currentHourWib: string;
  members: UploadScheduleMember[];
  registeredUsers: Array<{ id: string; nama: string; role: string }>;
  dailyRows: DailyShiftAuditRow[];
  complianceByPic: PicComplianceRow[];
  activityLogs: UploadActivityLogItem[];
  todaySummary: {
    pagiPic: string | null;
    pagiKategori: string | null;
    pagiStatus: string | null;
    pagiUploadCount: number;
    siangPic: string | null;
    siangKategori: string | null;
    siangStatus: string | null;
    siangUploadCount: number;
  };
  summary: {
    totalElapsedShifts: number;
    totalPatuhShifts: number;
    totalMissedShifts: number;
    totalUploadsInMonth: number;
    activeMemberCount: number;
  };
}
