"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import {
  Award,
  CalendarCheck2,
  Clock,
  Database,
  Search,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { BiChartCard } from "@/components/analytics/bi-chart-card";
import type { PicUploadAnalyticsResponse } from "@/types/analytics";

interface TabPicUploadsProps {
  data: PicUploadAnalyticsResponse | null;
  loading: boolean;
}

const fmtInt = new Intl.NumberFormat("id-ID");

function ratingBadgeClass(rating: string): string {
  switch (rating) {
    case "SANGAT_DISIPLIN":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "DISIPLIN":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "CUKUP":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "PERLU_EVALUASI":
      return "border-rose-200 bg-rose-50 text-rose-800";
    case "AKTIF":
      return "border-indigo-200 bg-indigo-50 text-indigo-800";
    default:
      return "border-slate-200 bg-slate-100 text-slate-600";
  }
}

export function TabPicUploads({ data, loading }: TabPicUploadsProps) {
  const [selectedPicLogFilter, setSelectedPicLogFilter] = useState<string>("ALL");
  const [picSearch, setPicSearch] = useState("");

  // 1. Stacked Bar + Compliance Line per PIC
  const picComplianceChartOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    const list = data.picLeaderboard;
    const names = list.map((p) => p.nama);

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross" },
      },
      legend: {
        top: 0,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 40, left: 48, right: 52, bottom: 56 },
      xAxis: {
        type: "category",
        data: names,
        axisLabel: {
          color: "#1E293B",
          fontSize: 11,
          fontWeight: 600,
          interval: 0,
          rotate: names.length > 8 ? 22 : 0,
        },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      yAxis: [
        {
          type: "value",
          name: "Jumlah Shift",
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#475569", fontSize: 11 },
          splitLine: { lineStyle: { color: "#F1F5F9" } },
        },
        {
          type: "value",
          name: "Kepatuhan %",
          min: 0,
          max: 100,
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#475569", fontSize: 11, formatter: "{value}%" },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Patuh (>=2x Upload)",
          type: "bar",
          stack: "shift",
          barMaxWidth: 32,
          itemStyle: { color: "#059669" },
          data: list.map((p) => p.patuhCount),
        },
        {
          name: "Minim (1x Upload)",
          type: "bar",
          stack: "shift",
          barMaxWidth: 32,
          itemStyle: { color: "#38BDF8" },
          data: list.map((p) => p.minimCount),
        },
        {
          name: "Digantikan PIC Lain",
          type: "bar",
          stack: "shift",
          barMaxWidth: 32,
          itemStyle: { color: "#F59E0B" },
          data: list.map((p) => p.digantikanCount),
        },
        {
          name: "Kelewat (0 Upload)",
          type: "bar",
          stack: "shift",
          barMaxWidth: 32,
          itemStyle: { color: "#DC2626", borderRadius: [4, 4, 0, 0] },
          data: list.map((p) => p.kelewatCount),
        },
        {
          name: "% Kepatuhan Jadwal",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          itemStyle: { color: "#00529B" },
          lineStyle: { width: 2.5, color: "#00529B" },
          data: list.map((p) => p.compliancePct),
        },
      ],
    };
  }, [data]);

  // 2. Frekuensi Sesi Upload (Sesuai Jadwal vs Bantu Shift Lain)
  const picSessionsChartOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    const sorted = [...data.picLeaderboard]
      .sort((a, b) => b.totalUploadSessions - a.totalUploadSessions)
      .reverse();

    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: {
        top: 0,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 36, left: 105, right: 26, bottom: 24 },
      xAxis: {
        type: "value",
        axisLabel: { color: "#475569", fontSize: 11 },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      yAxis: {
        type: "category",
        data: sorted.map((p) => p.nama),
        axisLabel: { color: "#1E293B", fontSize: 11, fontWeight: 600 },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      series: [
        {
          name: "Upload Sesuai Jadwal Sendiri",
          type: "bar",
          stack: "sess",
          barMaxWidth: 20,
          itemStyle: { color: "#00529B" },
          data: sorted.map((p) => p.uploadSesuaiJadwal),
        },
        {
          name: "Bantu / Backup Shift Lain",
          type: "bar",
          stack: "sess",
          barMaxWidth: 20,
          itemStyle: { color: "#0D9488", borderRadius: [0, 5, 5, 0] },
          data: sorted.map((p) => p.uploadBantuShiftLain),
        },
      ],
    };
  }, [data]);

  // 3. Sebaran Jam Penarikan Upload (06:00 - 23:00 WIB)
  const hourlyChartOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    const operational = data.hourlyDistribution.filter(
      (h) => h.hourNum >= 6 || h.sessions > 0
    );

    return {
      tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
      legend: {
        top: 0,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 38, left: 46, right: 54, bottom: 32 },
      xAxis: {
        type: "category",
        data: operational.map((h) => h.hour),
        axisLabel: { color: "#475569", fontSize: 11 },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      yAxis: [
        {
          type: "value",
          name: "Frekuensi",
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#475569", fontSize: 11 },
          splitLine: { lineStyle: { color: "#F1F5F9" } },
        },
        {
          type: "value",
          name: "Rata2 Baris",
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#64748B", fontSize: 11 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Frekuensi Upload per Jam",
          type: "bar",
          barMaxWidth: 24,
          data: operational.map((h) => ({
            value: h.sessions,
            itemStyle: {
              color: h.shiftCode === "SIANG" ? "#7C3AED" : "#0284C7",
              borderRadius: [5, 5, 0, 0],
            },
          })),
        },
        {
          name: "Rata-rata Baris per Upload",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: "#D97706" },
          lineStyle: { width: 2, color: "#D97706" },
          data: operational.map((h) => h.avgRows),
        },
      ],
    };
  }, [data]);

  // 4. Tren Harian Sesi Upload & Efisiensi Deduplikasi
  const dailyUploadOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    const trend = data.dailyUploadTrend;
    return {
      tooltip: { trigger: "axis" },
      legend: {
        top: 0,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 38, left: 56, right: 48, bottom: 32 },
      xAxis: {
        type: "category",
        data: trend.map((d) => d.tanggal.slice(5)),
        axisLabel: { color: "#475569", fontSize: 11 },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      yAxis: [
        {
          type: "value",
          name: "Baris Data",
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#475569", fontSize: 11 },
          splitLine: { lineStyle: { color: "#F1F5F9" } },
        },
        {
          type: "value",
          name: "Sesi",
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#475569", fontSize: 11 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Pesanan Baru Unik (Inserted)",
          type: "bar",
          stack: "rows",
          barMaxWidth: 22,
          itemStyle: { color: "#00529B" },
          data: trend.map((d) => d.insertedCount),
        },
        {
          name: "Update Pesanan Masih Pending",
          type: "bar",
          stack: "rows",
          barMaxWidth: 22,
          itemStyle: { color: "#93C5FD", borderRadius: [4, 4, 0, 0] },
          data: trend.map((d) => d.updatedCount + d.unchangedCount),
        },
        {
          name: "Jumlah Sesi Upload",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: "#059669" },
          lineStyle: { width: 2.5, color: "#059669" },
          data: trend.map((d) => d.sessions),
        },
      ],
    };
  }, [data]);

  const filteredLeaderboard = useMemo(() => {
    if (!data) return [];
    const q = picSearch.trim().toLowerCase();
    if (!q) return data.picLeaderboard;
    return data.picLeaderboard.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        (p.regionLabel ?? "").toLowerCase().includes(q)
    );
  }, [data, picSearch]);

  const filteredLogs = useMemo(() => {
    if (!data) return [];
    if (selectedPicLogFilter === "ALL") return data.recentLogs;
    return data.recentLogs.filter(
      (l) => l.uploadedBy.toUpperCase() === selectedPicLogFilter
    );
  }, [data, selectedPicLogFilter]);

  if (!data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        {loading
          ? "Memuat rekapitulasi upload PIC..."
          : "Data rekap upload PIC belum tersedia."}
      </div>
    );
  }

  const s = data.summary;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Kepatuhan Jadwal Piket Tim</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-emerald-700 tabular-nums sm:text-3xl">
              {s.teamCompliancePct}%
            </span>
            <span className="text-xs font-semibold text-slate-500">
              kepatuhan pribadi
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              Cakupan termasuk backup:{" "}
              <strong className="text-slate-800">{s.slotCoveragePct}%</strong>
            </span>
            <span className="font-semibold text-rose-600">
              Kelewat: {s.kelewatShifts}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Sesi Upload Monitoring</span>
            <UploadCloud className="h-4 w-4 text-[#00529B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-slate-900 tabular-nums sm:text-3xl">
              {fmtInt.format(s.totalUploadSessions)}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              kali tarikan
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              Shift Pagi (07–17):{" "}
              <strong className="text-sky-700">{fmtInt.format(s.pagiSessions)}</strong>
            </span>
            <span>
              Shift Siang (17–22):{" "}
              <strong className="text-violet-700">{fmtInt.format(s.siangSessions)}</strong>
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Eksekusi Slot Shift Berjalan</span>
            <CalendarCheck2 className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-slate-900 tabular-nums sm:text-3xl">
              {s.patuhShifts + s.minimShifts + s.digantikanShifts}
            </span>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              / {s.totalScheduledElapsed} shift terjadwal
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              Patuh &ge;2x: <strong className="text-emerald-700">{s.patuhShifts}</strong>
            </span>
            <span>
              Minim 1x: <strong className="text-sky-700">{s.minimShifts}</strong> • Backup:{" "}
              <strong className="text-amber-700">{s.digantikanShifts}</strong>
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Volume Baris & Efisiensi Dedup</span>
            <Database className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-slate-900 tabular-nums sm:text-3xl">
              {fmtInt.format(s.totalRowsProcessed)}
            </span>
            <span className="text-xs font-semibold text-slate-500">baris Excel</span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              Shipment Unik:{" "}
              <strong className="text-[#00529B]">
                {fmtInt.format(s.totalUniqueInserted)}
              </strong>
            </span>
            <span className="font-semibold text-emerald-700">
              Hemat DB {s.dedupSavedPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Row 1 Charts: Compliance per PIC + Total Sessions per PIC */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <BiChartCard
            title="Perbandingan Kepatuhan Jadwal Upload per PIC"
            subtitle="Evaluasi objektif pelaksanaan shift terjadwal (Patuh >=2x upload per shift, Minim 1x, Digantikan, atau Kelewat)"
            option={picComplianceChartOption}
            height={350}
            loading={loading}
            empty={data.picLeaderboard.length === 0}
            exportFilename={`kepatuhan-upload-pic-${data.meta.dateFrom}`}
            onBarOrSliceClick={({ name }) => setSelectedPicLogFilter(name)}
          />
        </div>

        <div className="xl:col-span-5">
          <BiChartCard
            title="Kontribusi Frekuensi Tarikan Data per PIC"
            subtitle="Membedakan sesi upload di jadwal piket sendiri vs inisiatif membantu shift rekan"
            option={picSessionsChartOption}
            height={350}
            loading={loading}
            empty={data.picLeaderboard.length === 0}
            exportFilename={`frekuensi-sesi-upload-pic-${data.meta.dateFrom}`}
            onBarOrSliceClick={({ name }) => setSelectedPicLogFilter(name)}
          />
        </div>
      </div>

      {/* Row 2 Charts: Hourly Discipline + Daily Upload Volume */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <BiChartCard
            title="Sebaran Jam Penarikan Data Monitoring (WIB)"
            subtitle="Biru = Shift Pagi (< 17:00 WIB) • Ungu = Shift Siang (>= 17:00 WIB) • Garis Oranye = Rata-rata baris per tarikan"
            option={hourlyChartOption}
            height={320}
            loading={loading}
            empty={s.totalUploadSessions === 0}
            exportFilename={`sebaran-jam-upload-${data.meta.dateFrom}`}
          />
        </div>

        <div className="xl:col-span-6">
          <BiChartCard
            title="Tren Harian Upload: Pesanan Baru Unik vs Update Pending"
            subtitle="Memperlihatkan jumlah pesanan baru tiap hari dibanding pesanan jam sebelumnya yang masih terbawa di tarikan berikutnya"
            option={dailyUploadOption}
            height={320}
            loading={loading}
            empty={data.dailyUploadTrend.length === 0}
            exportFilename={`tren-harian-upload-${data.meta.dateFrom}`}
          />
        </div>
      </div>

      {/* Comprehensive PIC Upload Scorecard Table */}
      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Award className="h-5 w-5 text-[#00529B]" />
            <div>
              <h3 className="text-[15px] font-bold text-slate-900">
                Rapor Lengkap Kinerja Upload Data Monitoring PIC
              </h3>
              <p className="text-xs text-slate-500">
                Periode {data.meta.dateFrom} s/d {data.meta.dateTo} (
                {data.meta.dayCount} hari) — klik baris PIC untuk menyaring log
                aktivitas di bawah
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={picSearch}
              onChange={(e) => setPicSearch(e.target.value)}
              placeholder="Cari nama PIC / Region..."
              className="h-8 w-52 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#00529B] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-3">#</th>
                <th className="px-3 py-3">Nama PIC</th>
                <th className="px-3 py-3">Region</th>
                <th className="px-3 py-3 text-center">Jadwal (P / S)</th>
                <th className="px-3 py-3 text-center">Shift Berjalan</th>
                <th className="px-3 py-3 text-center">Patuh / Minim</th>
                <th className="px-3 py-3 text-center">Kelewat</th>
                <th className="px-3 py-3 text-right">% Kepatuhan</th>
                <th className="px-3 py-3">Predikat</th>
                <th className="px-3 py-3 text-right">Sesi Upload (Bantu)</th>
                <th className="px-4 py-3 text-right">Total Baris</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLeaderboard.map((p, idx) => {
                const isSelected = selectedPicLogFilter === p.nama;
                return (
                  <tr
                    key={p.nama}
                    onClick={() =>
                      setSelectedPicLogFilter((prev) =>
                        prev === p.nama ? "ALL" : p.nama
                      )
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected ? "bg-blue-50/70" : "hover:bg-slate-50/90"
                    }`}
                  >
                    <td className="px-4 py-2.5 font-mono text-[11px] font-bold text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-900">
                      {p.nama}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {p.regionLabel || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-center tabular-nums">
                      <span className="font-semibold text-slate-800">
                        {p.scheduledTotal}
                      </span>{" "}
                      <span className="text-[11px] text-slate-400">
                        ({p.scheduledPagi}P / {p.scheduledSiang}S)
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-slate-700 tabular-nums">
                      {p.scheduledElapsed}
                    </td>
                    <td className="px-3 py-2.5 text-center tabular-nums">
                      <span className="font-bold text-emerald-700">
                        {p.patuhCount}
                      </span>{" "}
                      /{" "}
                      <span className="font-semibold text-sky-700">
                        {p.minimCount}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center tabular-nums">
                      {p.kelewatCount > 0 ? (
                        <span className="inline-flex min-w-6 justify-center rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-700">
                          {p.kelewatCount}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-slate-900 tabular-nums">
                      {p.compliancePct}%
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${ratingBadgeClass(
                          p.rating
                        )}`}
                      >
                        {p.ratingLabel}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <span className="font-bold text-[#00529B]">
                        {fmtInt.format(p.totalUploadSessions)}x
                      </span>{" "}
                      {p.uploadBantuShiftLain > 0 && (
                        <span className="text-[11px] font-semibold text-teal-700">
                          (+{p.uploadBantuShiftLain} bantu)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-700 tabular-nums">
                      {fmtInt.format(p.totalRowsUploaded)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit Log Riwayat Tarikan Upload */}
      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Detail Sesi Upload Monitoring (
              {fmtInt.format(filteredLogs.length)} log terbaru)
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Filter PIC:</span>
            <select
              value={selectedPicLogFilter}
              onChange={(e) => setSelectedPicLogFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-[#00529B] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Semua PIC</option>
              {data.picLeaderboard.map((p) => (
                <option key={p.nama} value={p.nama}>
                  {p.nama} ({p.totalUploadSessions}x)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="max-h-[300px] overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-3 py-2.5">Jam Tarikan</th>
                <th className="px-3 py-2.5">Shift</th>
                <th className="px-3 py-2.5">Diupload Oleh</th>
                <th className="px-3 py-2.5 text-right">Total Baris</th>
                <th className="px-3 py-2.5 text-right">Shipment Baru</th>
                <th className="px-3 py-2.5 text-right">Diperbarui / Sama</th>
                <th className="px-4 py-2.5 text-right">DS / REG</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Belum ada log upload pada filter ini.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2 font-mono font-semibold text-slate-800">
                      {log.tanggal}
                    </td>
                    <td className="px-3 py-2 font-mono font-bold text-[#00529B]">
                      {log.jam}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[10.5px] font-bold ${
                          log.shiftCode === "SIANG"
                            ? "bg-violet-50 text-violet-800"
                            : "bg-sky-50 text-sky-800"
                        }`}
                      >
                        {log.shiftCode}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-bold text-slate-900">
                      {log.uploadedBy}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                      {fmtInt.format(log.totalRows)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">
                      +{fmtInt.format(log.insertedCount)}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                      {fmtInt.format(log.updatedCount)} /{" "}
                      {fmtInt.format(log.unchangedCount)}
                    </td>
                    <td className="px-4 py-2 text-right text-slate-600 tabular-nums">
                      {fmtInt.format(log.dsCount)} / {fmtInt.format(log.regCount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
