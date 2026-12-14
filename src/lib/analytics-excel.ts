import * as XLSX from "xlsx";
import type {
  AnalyticsDrilldownRow,
  AnalyticsGlobalFilters,
  AnalyticsOverviewResponse,
  PicUploadAnalyticsResponse,
} from "@/types/analytics";

function autoFitSheetColumns(rows: Array<Record<string, unknown>>): XLSX.ColInfo[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    let maxLen = key.length;
    const sampleCount = Math.min(rows.length, 300);
    for (let i = 0; i < sampleCount; i++) {
      const val = rows[i][key];
      const str = val === null || val === undefined ? "" : String(val);
      if (str.length > maxLen) {
        maxLen = str.length;
      }
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 54) };
  });
}

function appendStyledSheet(
  wb: XLSX.WorkBook,
  sheetName: string,
  rows: Array<Record<string, unknown>>
) {
  const safeRows =
    rows.length > 0 ? rows : [{ Informasi: "Tidak ada data pada filter ini" }];
  const ws = XLSX.utils.json_to_sheet(safeRows);
  ws["!cols"] = autoFitSheetColumns(safeRows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
}

function sourceLabel(src: string): string {
  switch (src) {
    case "TOKO":
      return "Anak Toko (TemPad)";
    case "AC":
      return "AC / AM (TemPad)";
    case "PIC":
      return "PIC HO (Sistem SAPA)";
    default:
      return "Belum Ada Respon";
  }
}

export function exportExecutiveWorkbook(params: {
  overview: AnalyticsOverviewResponse | null;
  picUploads: PicUploadAnalyticsResponse | null;
  filters: AnalyticsGlobalFilters;
  detailRows?: AnalyticsDrilldownRow[];
}) {
  const { overview, picUploads, filters, detailRows } = params;
  const wb = XLSX.utils.book_new();

  // 1. Sheet Ringkasan Eksekutif & KPI
  if (overview) {
    const cur = overview.kpis.current;
    const prev = overview.kpis.previous;
    const summaryRows: Array<Record<string, unknown>> = [
      {
        Metrik: "Rentang Tanggal Laporan",
        "Periode Aktif": `${overview.meta.dateFrom} s/d ${overview.meta.dateTo} (${overview.meta.dayCount} hari)`,
        "Periode Pembanding": prev
          ? `${overview.meta.prevDateFrom} s/d ${overview.meta.prevDateTo}`
          : "-",
        Keterangan: `Filter: Region=${filters.region}, Cabang=${filters.cabang}, Tipe=${filters.tipe}, SLA=${filters.sla}, PIC=${filters.pic}`,
      },
      {
        Metrik: "Total Pesanan Pantauan / Deviasi Monitoring",
        "Periode Aktif": cur.totalTickets,
        "Periode Pembanding": prev?.totalTickets ?? "-",
        Keterangan:
          overview.kpis.deltas?.totalTicketsPct !== null &&
          overview.kpis.deltas?.totalTicketsPct !== undefined
            ? `Perubahan ${overview.kpis.deltas.totalTicketsPct > 0 ? "+" : ""}${overview.kpis.deltas.totalTicketsPct}%`
            : "Seluruh pesanan masuk monitoring (melewati SLA / perlu validasi)",
      },
      {
        Metrik: "Melewati Target > 1 Jam (SLA Tier 4–7)",
        "Periode Aktif": `${cur.overOneHourCount} (${cur.overOneHourPct}%)`,
        "Periode Pembanding": prev
          ? `${prev.overOneHourCount} (${prev.overOneHourPct}%)`
          : "-",
        Keterangan: "Pesanan > 1 Jam s/d > 12 Jam",
      },
      {
        Metrik: "Pantauan Dini < 1 Jam (SLA Tier 1–3)",
        "Periode Aktif": `${cur.earlyAlertCount} (${cur.earlyAlertPct}%)`,
        "Periode Pembanding": prev
          ? `${prev.earlyAlertCount} (${prev.earlyAlertPct}%)`
          : "-",
        Keterangan: "Termasuk Req Batal dini konsumen & kendala awal sebelum 1 jam",
      },
      {
        Metrik: "Sudah Di-Follow-Up (Toko / AC / PIC)",
        "Periode Aktif": `${cur.followedUpCount} (${cur.followedUpPct}%)`,
        "Periode Pembanding": prev
          ? `${prev.followedUpCount} (${prev.followedUpPct}%)`
          : "-",
        Keterangan: `${cur.mappedGroupingCount} pesanan (${cur.mappedGroupingPct}%) sudah terpetakan alasan Grouping`,
      },
      {
        Metrik: "Sudah Selesai Diproses",
        "Periode Aktif": `${cur.resolvedCount} (${cur.resolvedPct}%)`,
        "Periode Pembanding": prev
          ? `${prev.resolvedCount} (${prev.resolvedPct}%)`
          : "-",
        Keterangan: "Status Monitoring selesai / ditutup",
      },
      {
        Metrik: "Pesanan Stuck Berulang (>= 2 Jam Tarikan)",
        "Periode Aktif": `${cur.repeatedPullCount} (${cur.repeatedPullPct}%)`,
        "Periode Pembanding": prev
          ? `${prev.repeatedPullCount} (${prev.repeatedPullPct}%)`
          : "-",
        Keterangan: `Rata-rata kemunculan tarikan: ${cur.avgJamCount}x`,
      },
      {
        Metrik: "Pengajuan Khusus AC/AM (Req Batal / Tidak Bisa POD / DC)",
        "Periode Aktif": cur.specialReqCount,
        "Periode Pembanding": prev?.specialReqCount ?? "-",
        Keterangan: `Req Batal: ${cur.reqBatalCount} | Tidak Bisa POD: ${cur.tidakBisaPodCount} | DC Belum: ${cur.dcBelumCount}`,
      },
      {
        Metrik: "Alasan (Grouping) Tertinggi #1",
        "Periode Aktif": overview.kpis.topGrouping?.name ?? "Belum ada",
        "Periode Pembanding": "-",
        Keterangan: overview.kpis.topGrouping
          ? `${overview.kpis.topGrouping.count} pesanan (${overview.kpis.topGrouping.pctOfMapped}% dari yang terpetakan)`
          : "-",
      },
    ];

    for (const src of overview.groupingAnalysis.responseSource) {
      summaryRows.push({
        Metrik: `Sumber Follow-Up: ${src.label}`,
        "Periode Aktif": `${src.count} (${src.pct}%)`,
        "Periode Pembanding": "-",
        Keterangan: "Kontribusi pengisian konfirmasi pesanan",
      });
    }

    for (const sla of overview.regionalAndChannel.slaDistribution) {
      summaryRows.push({
        Metrik: `Distribusi SLA ${sla.sla}`,
        "Periode Aktif": `${sla.total} (${sla.pct}%)`,
        "Periode Pembanding": `DS: ${sla.dsCount} | REG: ${sla.regCount}`,
        Keterangan: `Selesai: ${sla.doneCount} | Pending: ${sla.pendingCount} | Follow-Up: ${sla.followedUpPct}%`,
      });
    }

    appendStyledSheet(wb, "1_Ringkasan_Eksekutif", summaryRows);

    // 2. Sheet Alasan Follow-Up (Grouping Pareto)
    const groupingRows: Array<Record<string, unknown>> =
      overview.groupingAnalysis.pareto.map((item, idx) => ({
        Ranking: idx + 1,
        "Alasan Follow-Up (Grouping)": item.grouping,
        "Jumlah Pesanan": item.count,
        "% dari Terpetakan": item.pctOfMapped,
        "% Kumulatif (Pareto)": item.cumulativePct,
        "% dari Seluruh Data": item.pctOfAll,
        "Lewat > 1 Jam": item.overOneHourCount,
        "% > 1 Jam": item.overOneHourPct,
        "Pantauan Dini < 1 Jam": item.earlyAlertCount,
        "Selesai Diproses": item.doneCount,
        "% Selesai": item.donePct,
        "Tipe DS": item.dsCount,
        "Tipe REG": item.regCount,
        "Respon Anak Toko": item.tokoSourceCount,
        "Respon AC/AM": item.acSourceCount,
        "Respon PIC HO": item.picSourceCount,
        "Stuck >= 2 Tarikan": item.repeatedPullCount,
      }));

    if (overview.groupingAnalysis.unmapped.count > 0) {
      groupingRows.push({
        Ranking: "-",
        "Alasan Follow-Up (Grouping)": "[BELUM DIISI GROUPING / BELUM FOLLOW-UP]",
        "Jumlah Pesanan": overview.groupingAnalysis.unmapped.count,
        "% dari Terpetakan": "-",
        "% Kumulatif (Pareto)": "-",
        "% dari Seluruh Data": overview.groupingAnalysis.unmapped.pctOfAll,
        "Lewat > 1 Jam": overview.groupingAnalysis.unmapped.overOneHourCount,
        "% > 1 Jam": "-",
        "Pantauan Dini < 1 Jam": overview.groupingAnalysis.unmapped.earlyAlertCount,
        "Selesai Diproses": "-",
        "% Selesai": "-",
        "Tipe DS": overview.groupingAnalysis.unmapped.dsCount,
        "Tipe REG": overview.groupingAnalysis.unmapped.regCount,
        "Respon Anak Toko": 0,
        "Respon AC/AM": 0,
        "Respon PIC HO": 0,
        "Stuck >= 2 Tarikan": "-",
      });
    }

    appendStyledSheet(wb, "2_Alasan_Grouping_SLA", groupingRows);

    // 3. Sheet Perbandingan Wilayah & Cabang
    const branchRows: Array<Record<string, unknown>> =
      overview.regionalAndChannel.branchLeaderboard.map((b, idx) => ({
        No: idx + 1,
        Region: b.region,
        Cabang: b.cabang,
        "PIC Penanggung Jawab": b.pic || "-",
        "Total Pesanan": b.total,
        "% Porsi Nasional": b.pctOfAll,
        "Tipe DS": b.dsCount,
        "Tipe REG": b.regCount,
        "Lewat > 1 Jam": b.overOneHourCount,
        "% > 1 Jam": b.overOneHourPct,
        "Sudah Follow-Up": b.followedUpCount,
        "% Follow-Up": b.followedUpPct,
        "Sudah Selesai": b.resolvedCount,
        "% Selesai": b.resolvedPct,
        "Stuck >= 2 Tarikan": b.stuckCount,
        "Pengajuan Req Batal": b.reqBatalCount,
        "Alasan Tertinggi": b.topGrouping || "-",
      }));

    appendStyledSheet(wb, "3_Perbandingan_Cabang", branchRows);
  }

  // 4. Sheet Rekap Kinerja Upload PIC
  if (picUploads) {
    const picRows: Array<Record<string, unknown>> = picUploads.picLeaderboard.map(
      (p, idx) => ({
        Ranking: idx + 1,
        "Nama PIC": p.nama,
        Region: p.regionLabel || "-",
        "Jadwal Pagi": p.scheduledPagi,
        "Jadwal Siang": p.scheduledSiang,
        "Total Jadwal": p.scheduledTotal,
        "Shift Sudah Berjalan": p.scheduledElapsed,
        "Shift Patuh (>=2x)": p.patuhCount,
        "Shift Minim (1x)": p.minimCount,
        "Shift Digantikan": p.digantikanCount,
        "Shift Kelewat": p.kelewatCount,
        "% Kepatuhan": p.compliancePct,
        Predikat: p.ratingLabel,
        "Sesi Upload Sesuai Jadwal": p.uploadSesuaiJadwal,
        "Sesi Bantu Shift Lain": p.uploadBantuShiftLain,
        "Total Sesi Upload": p.totalUploadSessions,
        "Hari Aktif Upload": p.activeDaysCount,
        "Total Baris Diproses": p.totalRowsUploaded,
        "Pesanan Baru Unik": p.insertedRows,
        "Update Pesanan Pending": p.updatedRows,
      })
    );
    appendStyledSheet(wb, "4_Rekap_Upload_PIC", picRows);
  }

  // 5. Sheet Data Detail Pesanan (jika diminta)
  if (detailRows && detailRows.length > 0) {
    const rawSheetRows: Array<Record<string, unknown>> = detailRows.map(
      (r, idx) => ({
        No: idx + 1,
        Tanggal: r.tanggal,
        "Jam Pertama": r.firstJam,
        "Jam Terakhir": r.lastJam,
        "Frekuensi Tarikan": r.jamCount,
        Tipe: r.tipe,
        "No Shipment": r.shipment,
        "Kode Toko": r.kodeToko || "-",
        "Nama Toko": r.namaToko || "-",
        Cabang: r.cabang || "-",
        Region: r.region || "-",
        "Status Order Pusat": r.statusOrderPusat || "-",
        SLA: r.sla || "-",
        "Nama AC": r.namaAc || "-",
        "Nama AM": r.namaAm || "-",
        "PIC HO": r.pic || "-",
        "Status Monitoring": r.status,
        "Sumber Follow-Up": sourceLabel(r.followupSource),
        "Alasan Follow-Up (Grouping)": r.grouping || "Belum Diisi",
        "Rincian Kendala / Catatan": r.kendala || "",
        "Diupdate Oleh": r.updatedBy || "-",
      })
    );
    appendStyledSheet(wb, "5_Data_Detail_Pesanan", rawSheetRows);
  }

  const fileName = `Laporan_Analytics_SAPA_${filters.dateFrom}_sd_${filters.dateTo}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export function exportDrilldownTableOnly(
  rows: AnalyticsDrilldownRow[],
  dateFrom: string,
  dateTo: string
) {
  const wb = XLSX.utils.book_new();
  const formatted: Array<Record<string, unknown>> = rows.map((r, idx) => ({
    No: idx + 1,
    Tanggal: r.tanggal,
    "Jam Pertama": r.firstJam,
    "Jam Terakhir": r.lastJam,
    "Frekuensi Tarikan": r.jamCount,
    Tipe: r.tipe,
    "No Shipment": r.shipment,
    "Kode Toko": r.kodeToko || "-",
    "Nama Toko": r.namaToko || "-",
    Cabang: r.cabang || "-",
    Region: r.region || "-",
    "Status Order Pusat": r.statusOrderPusat || "-",
    SLA: r.sla || "-",
    "Nama AC": r.namaAc || "-",
    "Nama AM": r.namaAm || "-",
    "PIC HO": r.pic || "-",
    "Status Monitoring": r.status,
    "Sumber Follow-Up": sourceLabel(r.followupSource),
    "Alasan Follow-Up (Grouping)": r.grouping || "Belum Diisi",
    "Rincian Kendala / Catatan": r.kendala || "",
    "Diupdate Oleh": r.updatedBy || "-",
  }));
  appendStyledSheet(wb, "Data_Tarikan_SAPA", formatted);
  XLSX.writeFile(
    wb,
    `Data_Tarikan_SAPA_${dateFrom}_sd_${dateTo}_${rows.length}_baris.xlsx`
  );
}
