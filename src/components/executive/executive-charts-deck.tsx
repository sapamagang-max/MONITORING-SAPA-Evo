"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { SlidersHorizontal } from "lucide-react";
import { ExecutiveChartCard } from "@/components/executive/executive-chart-card";

export interface ExecSummaryData {
  total: number;
  pending: number;
  done: number;
  completionPct: number;
  dsTotal: number;
  dsPending: number;
  dsDone: number;
  regTotal: number;
  regPending: number;
  regDone: number;
  daySlaTotal: number;
  daySlaPending: number;
  over12hPending: number;
  activeAcCount: number;
  neverOpenedAcCount: number;
  waConfirmedCount: number;
  waOpenedUnconfirmedCount: number;
  unresponsiveAfterWaCount: number;
}

export interface ExecRegionRow {
  region: string;
  branchCount: number;
  total: number;
  pending: number;
  done: number;
  completionPct: number;
  dsTotal: number;
  dsPending: number;
  regTotal: number;
  regPending: number;
  daySlaPending: number;
  over12hPending: number;
  activeAcCount: number;
}

export interface ExecBranchRow {
  region: string;
  cabang: string;
  pic: string;
  koordinator: string;
  total: number;
  pending: number;
  done: number;
  completionPct: number;
  dsTotal: number;
  dsPending: number;
  regTotal: number;
  regPending: number;
  daySlaPending: number;
  over12hPending: number;
}

export interface ExecPicRow {
  pic: string;
  role: string;
  branchesCount: number;
  totalTickets: number;
  pendingTickets: number;
  doneTickets: number;
  completionPct: number;
  daySlaPending: number;
  waConfirmedCount: number;
  waOpenedCount: number;
  waUniqueTargets: number;
}

export interface ExecSlaBucket {
  label: string;
  severity: string;
  total: number;
  pending: number;
}

export interface ExecGroupingParetoRow {
  grouping: string;
  count: number;
  pending: number;
  pct: number;
  cumPct: number;
}

export interface ExecHourlyRow {
  jam: string;
  total: number;
  pending: number;
  done: number;
  dsPending: number;
  regPending: number;
}

export interface ExecActiveAcRow {
  actorRole: string;
  actorName: string;
  cabang: string;
  region: string;
  sessionCount: number;
  totalActiveSeconds: number;
  durationLabel: string;
  pendingCount: number;
  daySlaPending: number;
}

const REGION_PALETTE = [
  "#00529B",
  "#E31E24",
  "#107C41",
  "#F59E0B",
  "#7C3AED",
  "#0EA5E9",
  "#EC4899",
];

const SLA_SEVERITY_COLORS: Record<string, string> = {
  critical: "#991B1B",
  high: "#DC2626",
  elevated: "#EA580C",
  warning: "#D97706",
  medium: "#F59E0B",
  moderate: "#0284C7",
  low: "#2563EB",
  normal: "#10B981",
};

function pillBtn(active: boolean) {
  return `cursor-pointer rounded-md px-2 py-0.5 text-[10.5px] font-black transition ${
    active
      ? "bg-zinc-900 text-white"
      : "bg-white text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-100"
  }`;
}

/**
 * Membangun ringkasan teks lengkap siap kirim WhatsApp Group Manajemen.
 */
export function buildFullExecutiveTextReport(params: {
  tanggal: string;
  scopeLabel: string;
  summary: ExecSummaryData;
  regions: ExecRegionRow[];
  branches: ExecBranchRow[];
  picPerformance: ExecPicRow[];
  groupingPareto: ExecGroupingParetoRow[];
  neverOpenedCount: number;
  unresponsiveWaCount: number;
}): string {
  const {
    tanggal,
    scopeLabel,
    summary,
    regions,
    branches,
    picPerformance,
    groupingPareto,
    neverOpenedCount,
    unresponsiveWaCount,
  } = params;

  const lines: string[] = [
    `*📊 LAPORAN EKSEKUTIF MONITORING SAPA*`,
    `Tanggal: *${tanggal}* | Cakupan: *${scopeLabel}*`,
    "",
    `*1. RINGKASAN NASIONAL*`,
    `• Total Order Pantauan: *${summary.total.toLocaleString("id-ID")}*`,
    `• Pending Aktif: *${summary.pending.toLocaleString("id-ID")}* (Selesai: *${summary.done.toLocaleString("id-ID")}* / *${summary.completionPct}%*)`,
    `• Pecahan Tipe: DS Pending *${summary.dsPending.toLocaleString("id-ID")}* | Reguler Pending *${summary.regPending.toLocaleString("id-ID")}*`,
    `• ⚠️ Day SLA (≥ 1 Hari): *${summary.daySlaPending.toLocaleString("id-ID")}* | > 12 Jam Hari Ini: *${summary.over12hPending.toLocaleString("id-ID")}*`,
    `• Kedisiplinan AC: *${summary.activeAcCount}* AC buka TemPad | *${neverOpenedCount}* AC belum buka`,
    `• Audit WA PIC: *${summary.waConfirmedCount}x* terverifikasi terkirim | *${unresponsiveWaCount}* AC belum proses meski sudah di-WA`,
  ];

  if (regions.length > 0) {
    lines.push("", `*2. PENDINGAN PER REGION*`);
    regions.forEach((r, idx) => {
      lines.push(
        `${idx + 1}. *${r.region}*: Pending *${r.pending}* (DS ${r.dsPending} / REG ${r.regPending}) | ⚠️ Day SLA: ${r.daySlaPending} | Selesai ${r.completionPct}%`
      );
    });
  }

  if (branches.length > 0) {
    lines.push("", `*3. TOP 5 CABANG PENDING TERTINGGI*`);
    branches.slice(0, 5).forEach((b, idx) => {
      lines.push(
        `${idx + 1}. *${b.cabang}* (${b.region}, PIC ${b.pic}): Pending *${b.pending}* | ⚠️ Day SLA: ${b.daySlaPending} | Selesai ${b.completionPct}%`
      );
    });
  }

  if (groupingPareto.length > 0) {
    lines.push("", `*4. TOP 5 ALASAN / GROUPING KENDALA*`);
    groupingPareto.slice(0, 5).forEach((g, idx) => {
      lines.push(
        `${idx + 1}. *${g.grouping}*: ${g.count} order (${g.pct}% | Pending ${g.pending})`
      );
    });
  }

  if (picPerformance.length > 0) {
    lines.push("", `*5. RINGKASAN KINERJA PIC / MAGANG*`);
    picPerformance.slice(0, 8).forEach((p) => {
      lines.push(
        `• *${p.pic}*: Selesai ${p.doneTickets}/${p.totalTickets} (${p.completionPct}%) | WA Terverifikasi ${p.waConfirmedCount}x`
      );
    });
  }

  lines.push("", `_Sumber: Command Center HO SAPA_`);
  return lines.join("\n");
}

// ============================================================================
// TAB 1 CHARTS: NASIONAL, CABANG, SLA RISK, PARETO GROUPING & TREN JAM
// ============================================================================

export function ExecutiveNationalCharts({
  tanggal,
  scopeLabel,
  summary,
  regions,
  branches,
  slaBreakdown,
  groupingPareto,
  hourlyTrend,
  onSelectRegion,
  onSelectBranch,
}: {
  tanggal: string;
  scopeLabel: string;
  summary: ExecSummaryData;
  regions: ExecRegionRow[];
  branches: ExecBranchRow[];
  slaBreakdown: ExecSlaBucket[];
  groupingPareto: ExecGroupingParetoRow[];
  hourlyTrend: ExecHourlyRow[];
  onSelectRegion: (region: string) => void;
  onSelectBranch: (cabang: string) => void;
}) {
  // Global label toggle
  const [showLabels, setShowLabels] = useState(true);

  // Chart 1 controls (Region)
  const [regionChartType, setRegionChartType] = useState<
    "stacked_combo" | "grouped_sla" | "donut"
  >("stacked_combo");

  // Chart 2 controls (Top Cabang)
  const [branchTopN, setBranchTopN] = useState<5 | 10 | 15>(10);
  const [branchMetric, setBranchMetric] = useState<
    "ds_reg" | "day_sla" | "low_pct"
  >("ds_reg");
  const [branchOrientation, setBranchOrientation] = useState<
    "horizontal" | "vertical"
  >("horizontal");

  // Chart 3 controls (SLA & Day SLA)
  const [slaChartType, setSlaChartType] = useState<"bar" | "donut">("bar");

  // Chart 4 controls (Grouping Pareto)
  const [paretoChartType, setParetoChartType] = useState<"pareto" | "donut">(
    "pareto"
  );
  const [paretoTopN, setParetoTopN] = useState<8 | 12>(12);

  // Chart 5 controls (Hourly Trend)
  const [hourlyChartType, setHourlyChartType] = useState<"area" | "bar">("area");
  const [hourlyMetric, setHourlyMetric] = useState<"pending_done" | "ds_reg">(
    "pending_done"
  );

  // ---- CHART 1: REGION ----
  const regionOption = useMemo<EChartsOption>(() => {
    const names = regions.map((r) => r.region);
    if (regionChartType === "donut") {
      return {
        tooltip: { trigger: "item", formatter: "{b}<br/>Pending: <b>{c}</b> ({d}%)" },
        legend: { bottom: 0, textStyle: { fontSize: 11, fontWeight: 600 } },
        color: REGION_PALETTE,
        series: [
          {
            name: "Pending Region",
            type: "pie",
            radius: ["44%", "74%"],
            center: ["50%", "44%"],
            itemStyle: { borderRadius: 8, borderColor: "#fff", borderWidth: 2 },
            label: {
              show: showLabels,
              formatter: "{b}\n{c} ({d}%)",
              fontSize: 11,
              fontWeight: 700,
            },
            data: regions.map((r) => ({ name: r.region, value: r.pending })),
          },
        ],
      };
    }

    if (regionChartType === "grouped_sla") {
      return {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        legend: { top: 0, textStyle: { fontSize: 11, fontWeight: 700 } },
        grid: { left: 42, right: 20, top: 38, bottom: 32 },
        xAxis: {
          type: "category",
          data: names,
          axisLabel: { fontSize: 11, fontWeight: 700 },
        },
        yAxis: { type: "value", splitLine: { lineStyle: { type: "dashed" } } },
        series: [
          {
            name: "Pending Aktif",
            type: "bar",
            barMaxWidth: 28,
            itemStyle: { color: "#00529B", borderRadius: [6, 6, 0, 0] },
            label: { show: showLabels, position: "top", fontSize: 10, fontWeight: 700 },
            data: regions.map((r) => r.pending),
          },
          {
            name: "⚠️ Day SLA (≥1 Hr)",
            type: "bar",
            barMaxWidth: 28,
            itemStyle: { color: "#E31E24", borderRadius: [6, 6, 0, 0] },
            label: { show: showLabels, position: "top", fontSize: 10, fontWeight: 700 },
            data: regions.map((r) => r.daySlaPending),
          },
          {
            name: "> 12 Jam",
            type: "bar",
            barMaxWidth: 28,
            itemStyle: { color: "#F59E0B", borderRadius: [6, 6, 0, 0] },
            label: { show: showLabels, position: "top", fontSize: 10, fontWeight: 700 },
            data: regions.map((r) => r.over12hPending),
          },
        ],
      };
    }

    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { fontSize: 11, fontWeight: 700 } },
      grid: { left: 46, right: 48, top: 38, bottom: 32 },
      xAxis: {
        type: "category",
        data: names,
        axisLabel: { fontSize: 11, fontWeight: 700 },
      },
      yAxis: [
        {
          type: "value",
          name: "Pending",
          nameTextStyle: { fontSize: 10, fontWeight: 700 },
          splitLine: { lineStyle: { type: "dashed" } },
        },
        {
          type: "value",
          name: "% Selesai",
          max: 100,
          nameTextStyle: { fontSize: 10, fontWeight: 700 },
          axisLabel: { formatter: "{value}%" },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Pending DS",
          type: "bar",
          stack: "pending",
          barMaxWidth: 36,
          itemStyle: { color: "#00529B" },
          label: {
            show: showLabels,
            position: "inside",
            color: "#fff",
            fontSize: 10,
            fontWeight: 700,
            formatter: (p) => (Number(p.value) > 0 ? String(p.value) : ""),
          },
          data: regions.map((r) => r.dsPending),
        },
        {
          name: "Pending REG",
          type: "bar",
          stack: "pending",
          barMaxWidth: 36,
          itemStyle: { color: "#10B981", borderRadius: [6, 6, 0, 0] },
          label: {
            show: showLabels,
            position: "inside",
            color: "#fff",
            fontSize: 10,
            fontWeight: 700,
            formatter: (p) => (Number(p.value) > 0 ? String(p.value) : ""),
          },
          data: regions.map((r) => r.regPending),
        },
        {
          name: "% Selesai",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 8,
          itemStyle: { color: "#E31E24" },
          lineStyle: { width: 3, color: "#E31E24" },
          label: {
            show: showLabels,
            position: "top",
            formatter: "{c}%",
            fontSize: 10,
            fontWeight: 800,
            color: "#991B1B",
          },
          data: regions.map((r) => r.completionPct),
        },
      ],
    };
  }, [regions, regionChartType, showLabels]);

  const regionTextSummary = useMemo(() => {
    const rows = regions.map(
      (r, idx) =>
        `${idx + 1}. *${r.region}*: Pending *${r.pending}* (DS ${r.dsPending} | REG ${r.regPending}) • ⚠️ Day SLA: ${r.daySlaPending} • Selesai: ${r.completionPct}%`
    );
    return [
      `*📊 KOMPARASI PENDINGAN PER REGION (${tanggal})*`,
      `Cakupan: ${scopeLabel} | Total Pending: *${summary.pending}*`,
      "",
      ...rows,
    ].join("\n");
  }, [regions, tanggal, scopeLabel, summary.pending]);

  // ---- CHART 2: TOP CABANG ----
  const sortedBranches = useMemo(() => {
    const copy = [...branches];
    if (branchMetric === "day_sla") {
      copy.sort(
        (a, b) =>
          b.daySlaPending - a.daySlaPending || b.pending - a.pending
      );
    } else if (branchMetric === "low_pct") {
      copy.sort((a, b) => a.completionPct - b.completionPct || b.pending - a.pending);
    } else {
      copy.sort((a, b) => b.pending - a.pending);
    }
    return copy.slice(0, branchTopN);
  }, [branches, branchTopN, branchMetric]);

  const branchOption = useMemo<EChartsOption>(() => {
    const ordered =
      branchOrientation === "horizontal"
        ? [...sortedBranches].reverse()
        : sortedBranches;
    const labels = ordered.map((b) => b.cabang.replace(/^DC\s+/i, ""));

    const catAxis = {
      type: "category" as const,
      data: labels,
      axisLabel: {
        fontSize: 10.5,
        fontWeight: 700,
        rotate: branchOrientation === "vertical" ? 28 : 0,
      },
    };
    const valAxis = {
      type: "value" as const,
      max: branchMetric === "low_pct" ? 100 : undefined,
      axisLabel:
        branchMetric === "low_pct" ? { formatter: "{value}%" } : undefined,
      splitLine: { lineStyle: { type: "dashed" as const } },
    };

    const isHoriz = branchOrientation === "horizontal";

    let series: EChartsOption["series"];
    if (branchMetric === "ds_reg") {
      series = [
        {
          name: "Pending DS",
          type: "bar",
          stack: "tot",
          barMaxWidth: 22,
          itemStyle: { color: "#00529B" },
          data: ordered.map((b) => b.dsPending),
        },
        {
          name: "Pending REG",
          type: "bar",
          stack: "tot",
          barMaxWidth: 22,
          itemStyle: {
            color: "#10B981",
            borderRadius: isHoriz ? [0, 5, 5, 0] : [5, 5, 0, 0],
          },
          label: {
            show: showLabels,
            position: isHoriz ? "right" : "top",
            fontSize: 10,
            fontWeight: 800,
            color: "#0F172A",
            formatter: (p) => {
              const row = ordered[p.dataIndex];
              return row ? String(row.pending) : "";
            },
          },
          data: ordered.map((b) => b.regPending),
        },
      ];
    } else if (branchMetric === "day_sla") {
      series = [
        {
          name: "⚠️ Day SLA (≥1 Hari)",
          type: "bar",
          barMaxWidth: 22,
          itemStyle: {
            color: "#DC2626",
            borderRadius: isHoriz ? [0, 6, 6, 0] : [6, 6, 0, 0],
          },
          label: {
            show: showLabels,
            position: isHoriz ? "right" : "top",
            fontSize: 10,
            fontWeight: 800,
            color: "#991B1B",
          },
          data: ordered.map((b) => b.daySlaPending),
        },
      ];
    } else {
      series = [
        {
          name: "% Selesai",
          type: "bar",
          barMaxWidth: 22,
          itemStyle: {
            color: "#F59E0B",
            borderRadius: isHoriz ? [0, 6, 6, 0] : [6, 6, 0, 0],
          },
          label: {
            show: showLabels,
            position: isHoriz ? "right" : "top",
            formatter: "{c}%",
            fontSize: 10,
            fontWeight: 800,
            color: "#92400E",
          },
          data: ordered.map((b) => b.completionPct),
        },
      ];
    }

    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { fontSize: 11, fontWeight: 700 } },
      grid: {
        left: isHoriz ? 102 : 44,
        right: 34,
        top: 34,
        bottom: isHoriz ? 26 : 56,
      },
      xAxis: isHoriz ? valAxis : catAxis,
      yAxis: isHoriz ? catAxis : valAxis,
      series,
    };
  }, [sortedBranches, branchMetric, branchOrientation, showLabels]);

  const branchTextSummary = useMemo(() => {
    const titleSuffix =
      branchMetric === "day_sla"
        ? "DAY SLA TERTINGGI"
        : branchMetric === "low_pct"
          ? "% PENYELESAIAN TERENDAH"
          : "PENDINGAN TERTINGGI";
    const rows = sortedBranches.map(
      (b, idx) =>
        `${idx + 1}. *${b.cabang}* (${b.region}, PIC ${b.pic}): Pending *${b.pending}* (DS ${b.dsPending}/REG ${b.regPending}) • ⚠️ Day SLA: ${b.daySlaPending} • Selesai ${b.completionPct}%`
    );
    return [
      `*🏢 TOP ${branchTopN} CABANG — ${titleSuffix} (${tanggal})*`,
      "",
      ...rows,
    ].join("\n");
  }, [sortedBranches, branchTopN, branchMetric, tanggal]);

  // ---- CHART 3: SLA & DAY SLA RISK ----
  const activeSlaBuckets = useMemo(
    () => slaBreakdown.filter((s) => s.pending > 0 || s.total > 0),
    [slaBreakdown]
  );

  const slaOption = useMemo<EChartsOption>(() => {
    if (slaChartType === "donut") {
      const nonZero = activeSlaBuckets.filter((s) => s.pending > 0);
      return {
        tooltip: { trigger: "item", formatter: "{b}<br/>Pending: <b>{c}</b> ({d}%)" },
        legend: { bottom: 0, textStyle: { fontSize: 10.5, fontWeight: 600 } },
        series: [
          {
            name: "Risiko SLA",
            type: "pie",
            radius: ["45%", "74%"],
            center: ["50%", "42%"],
            itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
            label: {
              show: showLabels,
              formatter: "{b}: {c} ({d}%)",
              fontSize: 10.5,
              fontWeight: 700,
            },
            data: nonZero.map((s) => ({
              name: s.label,
              value: s.pending,
              itemStyle: { color: SLA_SEVERITY_COLORS[s.severity] || "#00529B" },
            })),
          },
        ],
      };
    }

    const rev = [...activeSlaBuckets].reverse();
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 100, right: 40, top: 18, bottom: 24 },
      xAxis: { type: "value", splitLine: { lineStyle: { type: "dashed" } } },
      yAxis: {
        type: "category",
        data: rev.map((s) => s.label),
        axisLabel: { fontSize: 11, fontWeight: 700 },
      },
      series: [
        {
          name: "Pending Aktif",
          type: "bar",
          barMaxWidth: 22,
          label: {
            show: showLabels,
            position: "right",
            fontSize: 11,
            fontWeight: 800,
          },
          data: rev.map((s) => ({
            value: s.pending,
            itemStyle: {
              color: SLA_SEVERITY_COLORS[s.severity] || "#00529B",
              borderRadius: [0, 6, 6, 0],
            },
          })),
        },
      ],
    };
  }, [activeSlaBuckets, slaChartType, showLabels]);

  const slaTextSummary = useMemo(() => {
    const rows = activeSlaBuckets.map(
      (s) => `• *${s.label}*: Pending *${s.pending}* (Total ${s.total})`
    );
    return [
      `*⏱️ DISTRIBUSI RISIKO SLA & DAY SLA (${tanggal})*`,
      `Cakupan: ${scopeLabel} | ⚠️ Day SLA Pending: *${summary.daySlaPending}*`,
      "",
      ...rows,
    ].join("\n");
  }, [activeSlaBuckets, tanggal, scopeLabel, summary.daySlaPending]);

  // ---- CHART 4: PARETO GROUPING ----
  const slicedPareto = useMemo(
    () => groupingPareto.slice(0, paretoTopN),
    [groupingPareto, paretoTopN]
  );

  const paretoOption = useMemo<EChartsOption>(() => {
    if (paretoChartType === "donut") {
      return {
        tooltip: { trigger: "item", formatter: "{b}<br/>Order: <b>{c}</b> ({d}%)" },
        legend: { bottom: 0, type: "scroll", textStyle: { fontSize: 10.5 } },
        color: REGION_PALETTE,
        series: [
          {
            name: "Alasan Follow-Up",
            type: "pie",
            radius: ["42%", "72%"],
            center: ["50%", "42%"],
            itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
            label: {
              show: showLabels,
              formatter: "{b}: {c}",
              fontSize: 10,
              fontWeight: 700,
            },
            data: slicedPareto.map((g) => ({
              name: g.grouping,
              value: g.count,
            })),
          },
        ],
      };
    }

    return {
      tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
      legend: { top: 0, textStyle: { fontSize: 11, fontWeight: 700 } },
      grid: { left: 46, right: 48, top: 38, bottom: 72 },
      xAxis: {
        type: "category",
        data: slicedPareto.map((g) =>
          g.grouping.length > 18 ? `${g.grouping.slice(0, 17)}…` : g.grouping
        ),
        axisLabel: { rotate: 28, fontSize: 10, fontWeight: 700 },
      },
      yAxis: [
        { type: "value", name: "Order", splitLine: { lineStyle: { type: "dashed" } } },
        {
          type: "value",
          name: "Kumulatif",
          max: 100,
          axisLabel: { formatter: "{value}%" },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Jumlah Order",
          type: "bar",
          barMaxWidth: 30,
          itemStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "#00529B" },
                { offset: 1, color: "#38BDF8" },
              ],
            },
            borderRadius: [6, 6, 0, 0],
          },
          label: { show: showLabels, position: "top", fontSize: 10, fontWeight: 700 },
          data: slicedPareto.map((g) => g.count),
        },
        {
          name: "% Kumulatif",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          itemStyle: { color: "#E31E24" },
          lineStyle: { width: 2.5, color: "#E31E24" },
          data: slicedPareto.map((g) => g.cumPct),
        },
      ],
    };
  }, [slicedPareto, paretoChartType, showLabels]);

  const paretoTextSummary = useMemo(() => {
    const rows = slicedPareto.map(
      (g, idx) =>
        `${idx + 1}. *${g.grouping}*: ${g.count} order (${g.pct}%, kumulatif ${g.cumPct}% | Pending ${g.pending})`
    );
    return [
      `*📌 PARETO ALASAN FOLLOW-UP / GROUPING (${tanggal})*`,
      `Cakupan: ${scopeLabel}`,
      "",
      ...rows,
    ].join("\n");
  }, [slicedPareto, tanggal, scopeLabel]);

  // ---- CHART 5: HOURLY TREND ----
  const hourlyOption = useMemo<EChartsOption>(() => {
    const jams = hourlyTrend.map((h) => h.jam);
    const isArea = hourlyChartType === "area";

    if (hourlyMetric === "ds_reg") {
      return {
        tooltip: { trigger: "axis" },
        legend: { top: 0, textStyle: { fontSize: 11, fontWeight: 700 } },
        grid: { left: 46, right: 20, top: 36, bottom: 30 },
        xAxis: { type: "category", data: jams, axisLabel: { fontSize: 10.5, fontWeight: 700 } },
        yAxis: { type: "value", splitLine: { lineStyle: { type: "dashed" } } },
        series: [
          {
            name: "Pending DS",
            type: isArea ? "line" : "bar",
            stack: isArea ? undefined : "hr",
            smooth: true,
            areaStyle: isArea ? { opacity: 0.22 } : undefined,
            itemStyle: { color: "#00529B" },
            label: { show: showLabels, position: "top", fontSize: 10, fontWeight: 700 },
            data: hourlyTrend.map((h) => h.dsPending),
          },
          {
            name: "Pending REG",
            type: isArea ? "line" : "bar",
            stack: isArea ? undefined : "hr",
            smooth: true,
            areaStyle: isArea ? { opacity: 0.22 } : undefined,
            itemStyle: { color: "#10B981" },
            label: { show: showLabels, position: "top", fontSize: 10, fontWeight: 700 },
            data: hourlyTrend.map((h) => h.regPending),
          },
        ],
      };
    }

    return {
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { fontSize: 11, fontWeight: 700 } },
      grid: { left: 46, right: 20, top: 36, bottom: 30 },
      xAxis: { type: "category", data: jams, axisLabel: { fontSize: 10.5, fontWeight: 700 } },
      yAxis: { type: "value", splitLine: { lineStyle: { type: "dashed" } } },
      series: [
        {
          name: "Pending Aktif",
          type: isArea ? "line" : "bar",
          smooth: true,
          areaStyle: isArea ? { opacity: 0.25 } : undefined,
          itemStyle: { color: "#E31E24" },
          lineStyle: { width: 3 },
          label: { show: showLabels, position: "top", fontSize: 10, fontWeight: 700 },
          data: hourlyTrend.map((h) => h.pending),
        },
        {
          name: "Selesai",
          type: isArea ? "line" : "bar",
          smooth: true,
          areaStyle: isArea ? { opacity: 0.18 } : undefined,
          itemStyle: { color: "#107C41" },
          lineStyle: { width: 3 },
          label: { show: showLabels, position: "top", fontSize: 10, fontWeight: 700 },
          data: hourlyTrend.map((h) => h.done),
        },
      ],
    };
  }, [hourlyTrend, hourlyChartType, hourlyMetric, showLabels]);

  const hourlyTextSummary = useMemo(() => {
    const rows = hourlyTrend.map(
      (h) =>
        `• Jam *${h.jam}*: Total ${h.total} | Pending *${h.pending}* (DS ${h.dsPending} / REG ${h.regPending}) | Selesai ${h.done}`
    );
    return [
      `*📈 TREN ORDER PER JAM TARIKAN (${tanggal})*`,
      `Cakupan: ${scopeLabel}`,
      "",
      ...rows,
    ].join("\n");
  }, [hourlyTrend, tanggal, scopeLabel]);

  return (
    <div className="space-y-4">
      {/* Mini Bar Pengaturan Studio Grafik */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-3.5 py-2">
        <div className="flex items-center gap-2 text-xs font-black text-zinc-900">
          <SlidersHorizontal className="h-4 w-4 text-[#00529B]" />
          <span>Studio Grafik Eksekutif (Klik Batang untuk Filter • Ekspor PNG / Salin Gambar / Salin Teks)</span>
        </div>
        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className={pillBtn(showLabels)}
        >
          {showLabels ? "Angka Label: ON" : "Angka Label: OFF"}
        </button>
      </div>

      {/* Baris 1: Region + Top Cabang */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <ExecutiveChartCard
            title="Komparasi Pendingan & % Selesai per Region"
            subtitle="Klik batang region untuk menyaring seluruh dashboard ke region tersebut"
            badgeText={`${tanggal} • ${scopeLabel}`}
            option={regionOption}
            textSummary={regionTextSummary}
            exportFilename={`region-pending-${tanggal}`}
            height={330}
            empty={regions.length === 0}
            onChartClick={(p) => {
              if (p.name) onSelectRegion(p.name);
            }}
            controls={
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-extrabold text-zinc-500">Mode:</span>
                <button
                  type="button"
                  onClick={() => setRegionChartType("stacked_combo")}
                  className={pillBtn(regionChartType === "stacked_combo")}
                >
                  DS/REG + % Selesai
                </button>
                <button
                  type="button"
                  onClick={() => setRegionChartType("grouped_sla")}
                  className={pillBtn(regionChartType === "grouped_sla")}
                >
                  Pending vs Day SLA
                </button>
                <button
                  type="button"
                  onClick={() => setRegionChartType("donut")}
                  className={pillBtn(regionChartType === "donut")}
                >
                  Donut Proporsi
                </button>
              </div>
            }
          />
        </div>

        <div className="lg:col-span-6">
          <ExecutiveChartCard
            title={`Peringkat Top ${branchTopN} Cabang`}
            subtitle="Sesuaikan metrik, jumlah cabang, dan arah batang sesuai kebutuhan rapat"
            badgeText={`${tanggal} • ${scopeLabel}`}
            option={branchOption}
            textSummary={branchTextSummary}
            exportFilename={`top-${branchTopN}-cabang-${tanggal}`}
            height={330}
            empty={sortedBranches.length === 0}
            onChartClick={(p) => {
              const matched = sortedBranches.find(
                (b) => b.cabang.replace(/^DC\s+/i, "") === p.name || b.cabang === p.name
              );
              if (matched) onSelectBranch(matched.cabang);
            }}
            controls={
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setBranchMetric("ds_reg")}
                    className={pillBtn(branchMetric === "ds_reg")}
                  >
                    Pending DS/REG
                  </button>
                  <button
                    type="button"
                    onClick={() => setBranchMetric("day_sla")}
                    className={pillBtn(branchMetric === "day_sla")}
                  >
                    ⚠️ Day SLA
                  </button>
                  <button
                    type="button"
                    onClick={() => setBranchMetric("low_pct")}
                    className={pillBtn(branchMetric === "low_pct")}
                  >
                    % Selesai Terendah
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  {([5, 10, 15] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setBranchTopN(n)}
                      className={pillBtn(branchTopN === n)}
                    >
                      Top {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setBranchOrientation((o) =>
                        o === "horizontal" ? "vertical" : "horizontal"
                      )
                    }
                    className={pillBtn(false)}
                  >
                    {branchOrientation === "horizontal" ? "↔ Horiz" : "↕ Vert"}
                  </button>
                </div>
              </div>
            }
          />
        </div>
      </div>

      {/* Baris 2: Risiko SLA/Day SLA + Pareto Grouping */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <ExecutiveChartCard
            title="Distribusi Risiko SLA & Day SLA"
            subtitle="Urutan keparahan dari order lintas hari (≥ 7 Hari) hingga < 1 Jam"
            badgeText={`⚠️ ${summary.daySlaPending} Day SLA`}
            option={slaOption}
            textSummary={slaTextSummary}
            exportFilename={`risiko-sla-day-sla-${tanggal}`}
            height={320}
            empty={activeSlaBuckets.length === 0}
            controls={
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] font-extrabold text-zinc-500">Tipe:</span>
                <button
                  type="button"
                  onClick={() => setSlaChartType("bar")}
                  className={pillBtn(slaChartType === "bar")}
                >
                  Batang Risiko
                </button>
                <button
                  type="button"
                  onClick={() => setSlaChartType("donut")}
                  className={pillBtn(slaChartType === "donut")}
                >
                  Donut
                </button>
              </div>
            }
          />
        </div>

        <div className="lg:col-span-7">
          <ExecutiveChartCard
            title="Pareto Alasan Follow-Up / Kendala (Grouping)"
            subtitle="Menampilkan akar masalah paling dominan & kurva kontribusi kumulatif (%)"
            badgeText={`${tanggal} • ${scopeLabel}`}
            option={paretoOption}
            textSummary={paretoTextSummary}
            exportFilename={`pareto-grouping-${tanggal}`}
            height={320}
            empty={slicedPareto.length === 0}
            emptyMessage="Belum ada data Grouping alasan yang terisi pada tanggal ini."
            controls={
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setParetoChartType("pareto")}
                    className={pillBtn(paretoChartType === "pareto")}
                  >
                    Grafik Pareto
                  </button>
                  <button
                    type="button"
                    onClick={() => setParetoChartType("donut")}
                    className={pillBtn(paretoChartType === "donut")}
                  >
                    Donut
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setParetoTopN(8)}
                    className={pillBtn(paretoTopN === 8)}
                  >
                    Top 8
                  </button>
                  <button
                    type="button"
                    onClick={() => setParetoTopN(12)}
                    className={pillBtn(paretoTopN === 12)}
                  >
                    Top 12
                  </button>
                </div>
              </div>
            }
          />
        </div>
      </div>

      {/* Baris 3: Tren Order per Jam Tarikan */}
      <ExecutiveChartCard
        title="Tren Order per Jam Tarikan (Intraday)"
        subtitle="Pantau pergerakan lonjakan pendingan sepanjang hari menurut jam tarikan"
        badgeText={`${tanggal} • ${scopeLabel}`}
        option={hourlyOption}
        textSummary={hourlyTextSummary}
        exportFilename={`tren-jam-tarikan-${tanggal}`}
        height={280}
        empty={hourlyTrend.length === 0}
        controls={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHourlyMetric("pending_done")}
                className={pillBtn(hourlyMetric === "pending_done")}
              >
                Pending vs Selesai
              </button>
              <button
                type="button"
                onClick={() => setHourlyMetric("ds_reg")}
                className={pillBtn(hourlyMetric === "ds_reg")}
              >
                Pending DS vs REG
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHourlyChartType("area")}
                className={pillBtn(hourlyChartType === "area")}
              >
                Garis &amp; Area
              </button>
              <button
                type="button"
                onClick={() => setHourlyChartType("bar")}
                className={pillBtn(hourlyChartType === "bar")}
              >
                Batang
              </button>
            </div>
          </div>
        }
      />
    </div>
  );
}

// ============================================================================
// TAB 2 CHART: KINERJA PIC / MAGANG
// ============================================================================

export function ExecutivePicCharts({
  tanggal,
  picPerformance,
}: {
  tanggal: string;
  picPerformance: ExecPicRow[];
}) {
  const [mode, setMode] = useState<"combo" | "pct">("combo");

  const activePics = useMemo(
    () => picPerformance.filter((p) => p.totalTickets > 0 || p.waConfirmedCount > 0),
    [picPerformance]
  );

  const option = useMemo<EChartsOption>(() => {
    const names = activePics.map((p) => p.pic);
    if (mode === "pct") {
      const sorted = [...activePics].sort((a, b) => a.completionPct - b.completionPct);
      return {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        grid: { left: 95, right: 44, top: 20, bottom: 26 },
        xAxis: { type: "value", max: 100, axisLabel: { formatter: "{value}%" } },
        yAxis: {
          type: "category",
          data: sorted.map((p) => p.pic),
          axisLabel: { fontSize: 11, fontWeight: 700 },
        },
        series: [
          {
            name: "% Penyelesaian",
            type: "bar",
            barMaxWidth: 22,
            itemStyle: { color: "#107C41", borderRadius: [0, 6, 6, 0] },
            label: { show: true, position: "right", formatter: "{c}%", fontWeight: 800 },
            data: sorted.map((p) => p.completionPct),
          },
        ],
      };
    }

    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { fontSize: 11, fontWeight: 700 } },
      grid: { left: 46, right: 48, top: 38, bottom: 44 },
      xAxis: {
        type: "category",
        data: names,
        axisLabel: { rotate: 20, fontSize: 11, fontWeight: 700 },
      },
      yAxis: [
        { type: "value", name: "Tiket", splitLine: { lineStyle: { type: "dashed" } } },
        { type: "value", name: "WA Valid", splitLine: { show: false } },
      ],
      series: [
        {
          name: "Selesai",
          type: "bar",
          stack: "pic",
          barMaxWidth: 32,
          itemStyle: { color: "#107C41" },
          data: activePics.map((p) => p.doneTickets),
        },
        {
          name: "Pending",
          type: "bar",
          stack: "pic",
          barMaxWidth: 32,
          itemStyle: { color: "#E31E24", borderRadius: [6, 6, 0, 0] },
          data: activePics.map((p) => p.pendingTickets),
        },
        {
          name: "WA Terverifikasi",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 9,
          itemStyle: { color: "#00529B" },
          lineStyle: { width: 3, color: "#00529B" },
          label: { show: true, position: "top", formatter: "{c}x", fontWeight: 800 },
          data: activePics.map((p) => p.waConfirmedCount),
        },
      ],
    };
  }, [activePics, mode]);

  const textSummary = useMemo(() => {
    const rows = activePics.map(
      (p, idx) =>
        `${idx + 1}. *${p.pic}*: Selesai *${p.doneTickets}/${p.totalTickets}* (${p.completionPct}%) • Pending ${p.pendingTickets} • WA Terverifikasi *${p.waConfirmedCount}x* (${p.waUniqueTargets} AC)`
    );
    return [`*👥 KINERJA TIM PIC / MAGANG (${tanggal})*`, "", ...rows].join("\n");
  }, [activePics, tanggal]);

  return (
    <ExecutiveChartCard
      title="Visualisasi Kinerja PIC / Magang & Follow-Up WA"
      subtitle="Bandingkan beban order, penyelesaian, dan jumlah kontak WA terverifikasi per PIC"
      badgeText={tanggal}
      option={option}
      textSummary={textSummary}
      exportFilename={`kinerja-pic-${tanggal}`}
      height={310}
      empty={activePics.length === 0}
      controls={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("combo")}
            className={pillBtn(mode === "combo")}
          >
            Beban Tiket + WA Terverifikasi
          </button>
          <button
            type="button"
            onClick={() => setMode("pct")}
            className={pillBtn(mode === "pct")}
          >
            Peringkat % Penyelesaian
          </button>
        </div>
      }
    />
  );
}

// ============================================================================
// TAB 3 CHARTS: KEPATUHAN & DURASI AKTIF AC/AM DI TEMPAD
// ============================================================================

export function ExecutiveAcActivityCharts({
  tanggal,
  activeList,
  neverOpenedCount,
}: {
  tanggal: string;
  activeList: ExecActiveAcRow[];
  neverOpenedCount: number;
}) {
  const totalMonitored = activeList.length + neverOpenedCount;
  const openRate =
    totalMonitored > 0
      ? Math.round((activeList.length / totalMonitored) * 1000) / 10
      : 0;

  const complianceOption = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: "item", formatter: "{b}: <b>{c} AC</b> ({d}%)" },
      legend: { bottom: 0, textStyle: { fontSize: 11, fontWeight: 700 } },
      title: {
        text: `${openRate}%`,
        subtext: "Buka TemPad",
        left: "center",
        top: "36%",
        textStyle: { fontSize: 28, fontWeight: 900, color: "#0F172A" },
        subtextStyle: { fontSize: 11, fontWeight: 700, color: "#64748B" },
      },
      series: [
        {
          type: "pie",
          radius: ["54%", "78%"],
          center: ["50%", "44%"],
          itemStyle: { borderRadius: 8, borderColor: "#fff", borderWidth: 3 },
          label: { show: true, formatter: "{b}\n{c} AC", fontSize: 11, fontWeight: 700 },
          data: [
            {
              name: "Sudah Buka TemPad",
              value: activeList.length,
              itemStyle: { color: "#107C41" },
            },
            {
              name: "Belum Buka (Ada Pending)",
              value: neverOpenedCount,
              itemStyle: { color: "#E31E24" },
            },
          ],
        },
      ],
    }),
    [activeList.length, neverOpenedCount, openRate]
  );

  const topDuration = useMemo(() => {
    return [...activeList]
      .sort((a, b) => b.totalActiveSeconds - a.totalActiveSeconds)
      .slice(0, 10)
      .reverse();
  }, [activeList]);

  const durationOption = useMemo<EChartsOption>(
    () => ({
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number };
          const row = typeof first?.dataIndex === "number" ? topDuration[first.dataIndex] : null;
          if (!row) return "";
          return `<b>${row.actorName}</b> (${row.cabang})<br/>Durasi Aktif: <b>${row.durationLabel}</b><br/>Sesi: ${row.sessionCount}x • Sisa Pending: ${row.pendingCount}`;
        },
      },
      grid: { left: 120, right: 56, top: 18, bottom: 26 },
      xAxis: {
        type: "value",
        name: "Menit",
        splitLine: { lineStyle: { type: "dashed" } },
      },
      yAxis: {
        type: "category",
        data: topDuration.map((a) => a.actorName),
        axisLabel: { fontSize: 10.5, fontWeight: 700 },
      },
      series: [
        {
          name: "Durasi (Menit)",
          type: "bar",
          barMaxWidth: 20,
          itemStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 1,
              y2: 0,
              colorStops: [
                { offset: 0, color: "#00529B" },
                { offset: 1, color: "#10B981" },
              ],
            },
            borderRadius: [0, 6, 6, 0],
          },
          label: {
            show: true,
            position: "right",
            fontSize: 10.5,
            fontWeight: 800,
            formatter: (p) => {
              const row = topDuration[p.dataIndex];
              return row ? row.durationLabel : "";
            },
          },
          data: topDuration.map((a) => Math.round((a.totalActiveSeconds / 60) * 10) / 10),
        },
      ],
    }),
    [topDuration]
  );

  const complianceText = [
    `*📱 KEPATUHAN BUKA TEMPAD-SAPA (${tanggal})*`,
    `• Tingkat Kepatuhan: *${openRate}%*`,
    `• AC/AM Aktif Membuka TemPad: *${activeList.length}*`,
    `• AC Punya Pendingan Belum Buka: *${neverOpenedCount}*`,
  ].join("\n");

  const durationText = [
    `*⏱️ TOP 10 DURASI AKTIF AC/AM DI TEMPAD-SAPA (${tanggal})*`,
    "",
    ...[...topDuration]
      .reverse()
      .map(
        (a, idx) =>
          `${idx + 1}. *${a.actorName}* (${a.cabang}): *${a.durationLabel}* (${a.sessionCount} sesi | Pending ${a.pendingCount})`
      ),
  ].join("\n");

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <ExecutiveChartCard
          title="Rasio Kepatuhan Buka TemPad-SAPA"
          subtitle="Perbandingan AC yang aktif membuka vs yang mengabaikan pendingan"
          badgeText={tanggal}
          option={complianceOption}
          textSummary={complianceText}
          exportFilename={`kepatuhan-tempad-ac-${tanggal}`}
          height={290}
          empty={totalMonitored === 0}
        />
      </div>

      <div className="lg:col-span-7">
        <ExecutiveChartCard
          title="Top 10 Durasi Aktif AC/AM di TemPad-SAPA"
          subtitle="Total waktu aktif (tab terlihat) diukur otomatis oleh heartbeat TemPad"
          badgeText={`${activeList.length} AC Aktif`}
          option={durationOption}
          textSummary={durationText}
          exportFilename={`durasi-aktif-ac-tempad-${tanggal}`}
          height={290}
          empty={topDuration.length === 0}
          emptyMessage="Belum ada sesi aktif AC/AM tercatat hari ini."
        />
      </div>
    </div>
  );
}
