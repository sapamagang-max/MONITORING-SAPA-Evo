export interface AnalyticsFacets {
  regions: string[];
  branches: string[];
  pics: string[];
  slas: string[];
  groupings: string[];
}

export interface AnalyticsOverviewMeta {
  dateFrom: string;
  dateTo: string;
  dayCount: number;
  compareEnabled: boolean;
  prevDateFrom: string;
  prevDateTo: string;
  servedFromRam: boolean;
  driveArchivedDaysUsed?: number;
  archiveNotice?: string | null;
  availableMinDate: string | null;
  availableMaxDate: string | null;
  facets: AnalyticsFacets;
}

export interface AnalyticsKpiSnapshot {
  totalTickets: number;
  overOneHourCount: number;
  overOneHourPct: number;
  earlyAlertCount: number;
  earlyAlertPct: number;
  followedUpCount: number;
  followedUpPct: number;
  mappedGroupingCount: number;
  mappedGroupingPct: number;
  unmappedGroupingCount: number;
  resolvedCount: number;
  resolvedPct: number;
  repeatedPullCount: number;
  repeatedPullPct: number;
  avgJamCount: number;
  specialReqCount: number;
  reqBatalCount: number;
  tidakBisaPodCount: number;
  dcBelumCount: number;
}

export interface AnalyticsKpiDeltas {
  totalTicketsPct: number | null;
  overOneHourCountPct: number | null;
  followedUpPctDiff: number;
  resolvedPctDiff: number;
  repeatedPullCountPct: number | null;
  specialReqCountPct: number | null;
}

export interface TopGroupingSummary {
  name: string;
  count: number;
  pctOfMapped: number;
  pctOfAll: number;
}

export interface GroupingSlaCount {
  sla: string;
  count: number;
}

export interface GroupingParetoItem {
  grouping: string;
  count: number;
  pctOfMapped: number;
  pctOfAll: number;
  cumulativePct: number;
  doneCount: number;
  donePct: number;
  overOneHourCount: number;
  overOneHourPct: number;
  earlyAlertCount: number;
  dsCount: number;
  regCount: number;
  tokoSourceCount: number;
  acSourceCount: number;
  picSourceCount: number;
  repeatedPullCount: number;
  slaBreakdown: GroupingSlaCount[];
  byRegion: Record<string, number>;
}

export interface UnmappedGroupingSummary {
  count: number;
  pctOfAll: number;
  overOneHourCount: number;
  earlyAlertCount: number;
  dsCount: number;
  regCount: number;
  slaBreakdown: GroupingSlaCount[];
}

export interface AnalyticsDailyTrendItem {
  tanggal: string;
  total: number;
  overOneHour: number;
  earlyAlert: number;
  resolved: number;
  followedUp: number;
  dsCount: number;
  regCount: number;
  topGroupings: Record<string, number>;
}

export interface ResponseSourceItem {
  key: "TOKO" | "AC" | "PIC" | "NONE";
  label: string;
  count: number;
  pct: number;
}

export interface ReqBatalReasonItem {
  reason: string;
  count: number;
  pct: number;
}

export interface ChannelPerfStats {
  tipe: "DS" | "REG";
  total: number;
  pct: number;
  overOneHourCount: number;
  overOneHourPct: number;
  resolvedCount: number;
  resolvedPct: number;
  followedUpCount: number;
  followedUpPct: number;
  stuckCount: number;
  reqBatalCount: number;
  topGrouping: string | null;
}

export interface SlaDistributionItem {
  sla: string;
  isOverOneHour: boolean;
  total: number;
  pct: number;
  dsCount: number;
  regCount: number;
  doneCount: number;
  pendingCount: number;
  followedUpCount: number;
  followedUpPct: number;
}

export interface RegionComparisonItem {
  region: string;
  total: number;
  pctOfAll: number;
  dsCount: number;
  regCount: number;
  overOneHourCount: number;
  overOneHourPct: number;
  resolvedCount: number;
  resolvedPct: number;
  followedUpCount: number;
  followedUpPct: number;
  stuckCount: number;
  topGrouping: string | null;
  topGroupingCount: number;
}

export interface BranchLeaderboardItem {
  cabang: string;
  region: string;
  pic: string;
  total: number;
  pctOfAll: number;
  dsCount: number;
  regCount: number;
  overOneHourCount: number;
  overOneHourPct: number;
  resolvedCount: number;
  resolvedPct: number;
  followedUpCount: number;
  followedUpPct: number;
  stuckCount: number;
  reqBatalCount: number;
  topGrouping: string | null;
  topGroupingCount: number;
  groupings: Record<string, number>;
}

export interface TopStoreItem {
  kodeToko: string;
  namaToko: string;
  cabang: string;
  tipe: string;
  namaAc: string;
  total: number;
  overOneHourCount: number;
  resolvedCount: number;
  resolvedPct: number;
  followedUpPct: number;
  topGrouping: string | null;
}

export interface TopAcItem {
  namaAc: string;
  cabang: string;
  total: number;
  overOneHourCount: number;
  followedUpCount: number;
  followedUpPct: number;
  resolvedCount: number;
  resolvedPct: number;
  reqBatalCount: number;
  topGrouping: string | null;
}

export interface AnalyticsOverviewResponse {
  ok: boolean;
  meta: AnalyticsOverviewMeta;
  kpis: {
    current: AnalyticsKpiSnapshot;
    previous: AnalyticsKpiSnapshot | null;
    deltas: AnalyticsKpiDeltas | null;
    topGrouping: TopGroupingSummary | null;
  };
  groupingAnalysis: {
    topGroupingNames: string[];
    pareto: GroupingParetoItem[];
    unmapped: UnmappedGroupingSummary;
    dailyTrend: AnalyticsDailyTrendItem[];
    responseSource: ResponseSourceItem[];
    reqBatalReasons: ReqBatalReasonItem[];
  };
  regionalAndChannel: {
    channelSplit: {
      ds: ChannelPerfStats;
      reg: ChannelPerfStats;
    };
    slaDistribution: SlaDistributionItem[];
    regionComparison: RegionComparisonItem[];
    branchLeaderboard: BranchLeaderboardItem[];
    topStores: TopStoreItem[];
    topAcs: TopAcItem[];
  };
}

export interface PicUploadSummary {
  totalUploadSessions: number;
  pagiSessions: number;
  siangSessions: number;
  totalScheduledElapsed: number;
  patuhShifts: number;
  minimShifts: number;
  digantikanShifts: number;
  kelewatShifts: number;
  teamCompliancePct: number;
  slotCoveragePct: number;
  totalRowsProcessed: number;
  totalUniqueInserted: number;
  totalExistingUpdated: number;
  totalUnchanged: number;
  totalDsRows: number;
  totalRegRows: number;
  dedupSavedRows: number;
  dedupSavedPct: number;
}

export interface PicUploadLeaderboardItem {
  nama: string;
  kategori: string;
  regionLabel: string | null;
  isActive: boolean;
  urutan: number;
  scheduledPagi: number;
  scheduledSiang: number;
  scheduledTotal: number;
  scheduledElapsed: number;
  patuhCount: number;
  minimCount: number;
  digantikanCount: number;
  kelewatCount: number;
  terlaksanaOwnCount: number;
  uploadSesuaiJadwal: number;
  uploadBantuShiftLain: number;
  totalUploadSessions: number;
  totalRowsUploaded: number;
  insertedRows: number;
  updatedRows: number;
  unchangedRows: number;
  dsRows: number;
  regRows: number;
  activeDaysCount: number;
  compliancePct: number;
  rating: string;
  ratingLabel: string;
}

export interface DailyUploadTrendItem {
  tanggal: string;
  sessions: number;
  pagiSessions: number;
  siangSessions: number;
  totalRows: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  dsCount: number;
  regCount: number;
  uniqueHoursCount: number;
  jams: string[];
  pagiPic: string | null;
  pagiStatus: string;
  siangPic: string | null;
  siangStatus: string;
}

export interface HourlyUploadDistItem {
  hour: string;
  hourNum: number;
  shiftCode: "PAGI" | "SIANG";
  sessions: number;
  totalRows: number;
  insertedRows: number;
  avgRows: number;
}

export interface UploadActivityLogRow {
  id: number;
  tanggal: string;
  jam: string;
  shiftCode: string;
  uploadedBy: string;
  totalRows: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  dsCount: number;
  regCount: number;
  createdAt: string;
}

export interface PicUploadAnalyticsResponse {
  ok: boolean;
  meta: {
    dateFrom: string;
    dateTo: string;
    dayCount: number;
  };
  summary: PicUploadSummary;
  picLeaderboard: PicUploadLeaderboardItem[];
  dailyUploadTrend: DailyUploadTrendItem[];
  hourlyDistribution: HourlyUploadDistItem[];
  recentLogs: UploadActivityLogRow[];
}

export interface AnalyticsDrilldownRow {
  id: number;
  tanggal: string;
  jam: string;
  firstJam: string;
  lastJam: string;
  jamCount: number;
  tipe: string;
  shipment: string;
  kodeToko: string | null;
  namaToko: string | null;
  cabang: string | null;
  region: string | null;
  namaKonsumen: string | null;
  statusOrderPusat: string | null;
  orderType: string | null;
  sla: string | null;
  namaAc: string | null;
  namaAm: string | null;
  pic: string | null;
  status: string;
  isDone: boolean;
  grouping: string | null;
  kendala: string | null;
  updatedBy: string | null;
  followupSource: "TOKO" | "AC" | "PIC" | "NONE";
}

export interface AnalyticsDrilldownResponse {
  ok: boolean;
  total: number;
  page: number;
  pageSize: number;
  truncated: boolean;
  servedFromRam: boolean;
  driveArchivedDaysUsed?: number;
  archiveNotice?: string | null;
  rows: AnalyticsDrilldownRow[];
}

export interface FriendlyArchiveDiagnostic {
  code: string;
  title: string;
  reason: string;
  solution: string;
  technical: string;
}

export interface DriveArchiveIndexItem {
  id: number;
  archiveScope:
    | "DAILY"
    | "REGION_DAILY"
    | "REGION_MONTHLY"
    | "REGION_YEARLY"
    | "NATIONAL_MONTHLY"
    | "NATIONAL_YEARLY"
    | string;
  periodKey: string;
  region: string;
  tanggal: string | null;
  rowCount: number;
  uniqueShipments: number;
  uploadLogCount: number;
  tempadLogCount: number;
  driveFolderId: string | null;
  excelFileId: string | null;
  excelFileName: string | null;
  excelWebLink: string | null;
  excelSizeBytes: number;
  auditExcelFileId: string | null;
  auditExcelWebLink: string | null;
  machineJsonlFileId: string | null;
  machineSummaryFileId: string | null;
  machineSizeBytes: number;
  status: "PENDING" | "UPLOADED" | "VERIFIED" | "FAILED" | string;
  verifiedAt: string | null;
  purgedFromDbAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DriveArchiveSettings {
  id: number;
  rootFolderName: string;
  autoBackupEnabled: boolean;
  autoPurgeOldestEnabled: boolean;
  retentionDays: number;
  maxPurgeDaysPerRun: number;
  backupHourWib: number;
  lastBackupRunAt: string | null;
  lastPurgeRunAt: string | null;
  lastRunStatus: string | null;
  lastRunSummary: string | null;
  updatedBy: string | null;
  updatedAt: string;
}

export interface AnalyticsArchivesResponse {
  ok: boolean;
  driveReady: boolean;
  settings: DriveArchiveSettings;
  lastDiagnostic?: FriendlyArchiveDiagnostic | null;
  summary: {
    totalDailyArchives: number;
    totalVerifiedDays: number;
    totalFailedDays?: number;
    totalPurgedDays: number;
    totalArchivedRows: number;
    totalExcelBytes: number;
    totalMachineBytes: number;
    cutoffDate: string;
    readyToPurgeCount: number;
    oldestReadyDate: string | null;
  };
  dailyArchives: DriveArchiveIndexItem[];
  regionDailyArchives: DriveArchiveIndexItem[];
  regionMonthlyArchives: DriveArchiveIndexItem[];
  regionYearlyArchives: DriveArchiveIndexItem[];
  nationalMonthlyArchives: DriveArchiveIndexItem[];
  nationalYearlyArchives: DriveArchiveIndexItem[];
}

export interface AnalyticsGlobalFilters {
  dateFrom: string;
  dateTo: string;
  compare: boolean;
  region: string;
  cabang: string;
  tipe: string;
  sla: string;
  pic: string;
  excludeSampaiTujuan: boolean;
}

export interface DrilldownPresetFilter {
  grouping?: string;
  source?: string;
  statusMode?: string;
  cabang?: string;
  region?: string;
  sla?: string;
  tipe?: string;
  search?: string;
}
