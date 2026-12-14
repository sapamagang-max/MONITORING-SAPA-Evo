"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  Repeat,
  Search,
  Sparkles,
} from "lucide-react";
import { BiChartCard } from "@/components/analytics/bi-chart-card";
import type {
  AnalyticsOverviewResponse,
  DrilldownPresetFilter,
} from "@/types/analytics";

interface TabGroupingSlaProps {
  data: AnalyticsOverviewResponse;
  onDrilldown: (preset: DrilldownPresetFilter) => void;
}

const fmtInt = new Intl.NumberFormat("id-ID");

function DeltaBadge({
  value,
  suffix = "%",
  invertGood = false,
}: {
  value: number | null | undefined;
  suffix?: string;
  invertGood?: boolean;
}) {
  if (value === null || value === undefined) return null;
  if (Math.abs(value) < 0.05) {
    return (
      <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
        0{suffix} vs periode lalu
      </span>
    );
  }
  const isUp = value > 0;
  const isGood = invertGood ? !isUp : isUp;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
        isGood
          ? "bg-emerald-50 text-emerald-700"
          : "bg-rose-50 text-rose-700"
      }`}
    >
      {isUp ? (
        <ArrowUpRight className="h-3 w-3" />
      ) : (
        <ArrowDownRight className="h-3 w-3" />
      )}
      {isUp ? "+" : ""}
      {value}
      {suffix} vs lalu
    </span>
  );
}

export function TabGroupingSla({ data, onDrilldown }: TabGroupingSlaProps) {
  const [includeUnmappedInPareto, setIncludeUnmappedInPareto] = useState(false);
  const [trendMode, setTrendMode] = useState<"VOLUME" | "GROUPINGS">("VOLUME");
  const [tableQuery, setTableQuery] = useState("");

  const cur = data.kpis.current;
  const deltas = data.kpis.deltas;
  const pareto = data.groupingAnalysis.pareto;
  const unmapped = data.groupingAnalysis.unmapped;

  // 1. Pareto 80/20 Chart Option
  const paretoOption = useMemo<EChartsOption>(() => {
    const baseItems = includeUnmappedInPareto
      ? [
          ...pareto.map((p) => ({
            name: p.grouping,
            count: p.count,
          })),
          ...(unmapped.count > 0
            ? [{ name: "Belum Diisi Grouping", count: unmapped.count }]
            : []),
        ].sort((a, b) => b.count - a.count)
      : pareto.map((p) => ({ name: p.grouping, count: p.count }));

    const topItems = baseItems.slice(0, 14);
    const total = baseItems.reduce((acc, x) => acc + x.count, 0) || 1;
    let running = 0;
    const names: string[] = [];
    const counts: number[] = [];
    const cumPcts: number[] = [];

    for (const item of topItems) {
      running += item.count;
      names.push(item.name);
      counts.push(item.count);
      cumPcts.push(Math.round((running / total) * 1000) / 10);
    }

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross" },
      },
      legend: {
        top: 0,
        right: 8,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 38, left: 52, right: 54, bottom: 76 },
      xAxis: {
        type: "category",
        data: names,
        axisLabel: {
          color: "#334155",
          fontSize: 11,
          interval: 0,
          rotate: names.length > 6 ? 26 : 0,
          formatter: (val: string) =>
            val.length > 22 ? `${val.slice(0, 21)}…` : val,
        },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      yAxis: [
        {
          type: "value",
          name: "Pesanan",
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#475569", fontSize: 11 },
          splitLine: { lineStyle: { color: "#F1F5F9" } },
        },
        {
          type: "value",
          name: "Kumulatif %",
          min: 0,
          max: 100,
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#64748B", fontSize: 11, formatter: "{value}%" },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Jumlah Pesanan",
          type: "bar",
          barMaxWidth: 36,
          data: counts,
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: (params) => {
              const label = names[params.dataIndex] ?? "";
              if (label === "Belum Diisi Grouping") return "#94A3B8";
              return params.dataIndex < 3 ? "#00529B" : "#0284C7";
            },
          },
        },
        {
          name: "% Kumulatif (Pareto)",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          data: cumPcts,
          itemStyle: { color: "#D97706" },
          lineStyle: { width: 2.5, color: "#D97706" },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { type: "dashed", color: "#DC2626", width: 1.2 },
            data: [{ yAxis: 80, name: "Batas Pareto 80%" }],
            label: {
              formatter: "80% Masalah Utama",
              color: "#DC2626",
              fontSize: 10,
            },
          },
        },
      ],
    };
  }, [pareto, unmapped, includeUnmappedInPareto]);

  // 2. Donut Chart — Sumber Follow-Up
  const sourceDonutOption = useMemo<EChartsOption>(() => {
    const colorMap: Record<string, string> = {
      TOKO: "#059669",
      AC: "#0284C7",
      PIC: "#00529B",
      NONE: "#CBD5E1",
    };
    const seriesData = data.groupingAnalysis.responseSource.map((s) => ({
      name: s.label,
      value: s.count,
      itemStyle: { color: colorMap[s.key] || "#64748B" },
    }));

    return {
      tooltip: {
        trigger: "item",
        formatter: "{b}: <b>{c}</b> ({d}%)",
      },
      legend: {
        bottom: 0,
        icon: "circle",
        textStyle: { color: "#334155", fontSize: 11 },
      },
      series: [
        {
          name: "Sumber Follow-Up",
          type: "pie",
          radius: ["48%", "74%"],
          center: ["50%", "44%"],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 6,
            borderColor: "#FFFFFF",
            borderWidth: 2,
          },
          label: {
            show: true,
            formatter: "{d}%",
            fontSize: 11,
            fontWeight: "bold",
            color: "#1E293B",
          },
          data: seriesData,
        },
      ],
    };
  }, [data.groupingAnalysis.responseSource]);

  // 3. Stacked Horizontal Bar — Top 10 Grouping x Kedalaman SLA
  const groupingSlaMatrixOption = useMemo<EChartsOption>(() => {
    const top10 = [...pareto].slice(0, 10).reverse();
    const yNames = top10.map((g) =>
      g.grouping.length > 26 ? `${g.grouping.slice(0, 25)}…` : g.grouping
    );

    const bucketUnder1h = top10.map((g) =>
      (g.slaBreakdown.slice(0, 3) || []).reduce((s, x) => s + x.count, 0)
    );
    const bucket1to2h = top10.map((g) => g.slaBreakdown[3]?.count ?? 0);
    const bucket2to6h = top10.map((g) => g.slaBreakdown[4]?.count ?? 0);
    const bucketOver6h = top10.map(
      (g) => (g.slaBreakdown[5]?.count ?? 0) + (g.slaBreakdown[6]?.count ?? 0)
    );

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
      },
      legend: {
        top: 0,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 34, left: 175, right: 24, bottom: 24 },
      xAxis: {
        type: "value",
        axisLabel: { color: "#475569", fontSize: 11 },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      yAxis: {
        type: "category",
        data: yNames,
        axisLabel: { color: "#1E293B", fontSize: 11, fontWeight: 600 },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      series: [
        {
          name: "Pantauan Dini (< 1 Jam)",
          type: "bar",
          stack: "sla",
          barMaxWidth: 22,
          itemStyle: { color: "#38BDF8" },
          data: bucketUnder1h,
        },
        {
          name: "> 1 Jam",
          type: "bar",
          stack: "sla",
          barMaxWidth: 22,
          itemStyle: { color: "#F59E0B" },
          data: bucket1to2h,
        },
        {
          name: "> 2 Jam",
          type: "bar",
          stack: "sla",
          barMaxWidth: 22,
          itemStyle: { color: "#EA580C" },
          data: bucket2to6h,
        },
        {
          name: "Kritis (> 6 s/d > 12 Jam)",
          type: "bar",
          stack: "sla",
          barMaxWidth: 22,
          itemStyle: { color: "#DC2626", borderRadius: [0, 4, 4, 0] },
          data: bucketOver6h,
        },
      ],
    };
  }, [pareto]);

  // 4. Daily Trend Chart (Volume vs Top Groupings)
  const dailyTrendOption = useMemo<EChartsOption>(() => {
    const trend = data.groupingAnalysis.dailyTrend;
    const dates = trend.map((d) => d.tanggal.slice(5)); // MM-DD

    if (trendMode === "GROUPINGS") {
      const palette = ["#00529B", "#D97706", "#059669", "#DC2626", "#7C3AED"];
      const topNames = data.groupingAnalysis.topGroupingNames.slice(0, 5);
      return {
        tooltip: { trigger: "axis" },
        legend: {
          top: 0,
          textStyle: { color: "#475569", fontSize: 11 },
        },
        grid: { top: 40, left: 48, right: 20, bottom: 32 },
        xAxis: {
          type: "category",
          data: dates,
          axisLabel: { color: "#475569", fontSize: 11 },
          axisLine: { lineStyle: { color: "#CBD5E1" } },
        },
        yAxis: {
          type: "value",
          axisLabel: { color: "#475569", fontSize: 11 },
          splitLine: { lineStyle: { color: "#F1F5F9" } },
        },
        series: topNames.map((gName, idx) => ({
          name: gName,
          type: "line",
          smooth: true,
          symbolSize: 6,
          lineStyle: { width: 2.5, color: palette[idx % palette.length] },
          itemStyle: { color: palette[idx % palette.length] },
          data: trend.map((d) => d.topGroupings[gName] ?? 0),
        })),
      };
    }

    return {
      tooltip: { trigger: "axis" },
      legend: {
        top: 0,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 40, left: 48, right: 20, bottom: 32 },
      xAxis: {
        type: "category",
        data: dates,
        axisLabel: { color: "#475569", fontSize: 11 },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: "#475569", fontSize: 11 },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      series: [
        {
          name: "Total Pesanan Pantauan",
          type: "bar",
          barMaxWidth: 26,
          itemStyle: { color: "#CBD5E1", borderRadius: [4, 4, 0, 0] },
          data: trend.map((d) => d.total),
        },
        {
          name: "Melewati > 1 Jam",
          type: "line",
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: "#DC2626" },
          lineStyle: { width: 2.5, color: "#DC2626" },
          data: trend.map((d) => d.overOneHour),
        },
        {
          name: "Sudah Di-Follow-Up",
          type: "line",
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: "#00529B" },
          lineStyle: { width: 2.5, color: "#00529B" },
          data: trend.map((d) => d.followedUp),
        },
        {
          name: "Selesai Diproses",
          type: "line",
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: "#059669" },
          lineStyle: { width: 2.5, color: "#059669" },
          data: trend.map((d) => d.resolved),
        },
      ],
    };
  }, [
    data.groupingAnalysis.dailyTrend,
    data.groupingAnalysis.topGroupingNames,
    trendMode,
  ]);

  // 5. Req Batal Reasons Chart
  const reqBatalOption = useMemo<EChartsOption>(() => {
    const items = data.groupingAnalysis.reqBatalReasons.slice(0, 8).reverse();
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { top: 14, left: 175, right: 36, bottom: 24 },
      xAxis: {
        type: "value",
        axisLabel: { color: "#475569", fontSize: 11 },
        splitLine: { lineStyle: { color: "#F1F5F9" } },
      },
      yAxis: {
        type: "category",
        data: items.map((x) =>
          x.reason.length > 26 ? `${x.reason.slice(0, 25)}…` : x.reason
        ),
        axisLabel: { color: "#1E293B", fontSize: 11, fontWeight: 600 },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      series: [
        {
          name: "Pengajuan Req Batal",
          type: "bar",
          barMaxWidth: 20,
          data: items.map((x) => x.count),
          itemStyle: { color: "#7C3AED", borderRadius: [0, 5, 5, 0] },
          label: {
            show: true,
            position: "right",
            fontSize: 11,
            color: "#334155",
            formatter: "{c}",
          },
        },
      ],
    };
  }, [data.groupingAnalysis.reqBatalReasons]);

  const filteredTablePareto = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    if (!q) return pareto;
    return pareto.filter((p) => p.grouping.toLowerCase().includes(q));
  }, [pareto, tableQuery]);

  const top1 = pareto[0];
  const top2 = pareto[1];

  return (
    <div className="space-y-6">
      {/* Executive Takeaway Banner */}
      <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-r from-[#00529B]/[0.06] via-sky-50/70 to-white px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#00529B] text-white shadow-xs">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 text-xs leading-relaxed text-slate-700 sm:text-[13px]">
            <span className="font-extrabold text-slate-900">
              Ringkasan Eksekutif ({data.meta.dateFrom} s/d {data.meta.dateTo}):{" "}
            </span>
            Tercatat{" "}
            <strong className="font-extrabold text-slate-900 tabular-nums">
              {fmtInt.format(cur.totalTickets)} pesanan
            </strong>{" "}
            masuk dalam pantauan deviasi monitoring — terdiri dari{" "}
            <strong className="font-bold text-rose-700 tabular-nums">
              {fmtInt.format(cur.overOneHourCount)} pesanan ({cur.overOneHourPct}
              %) melewati target 1 jam
            </strong>{" "}
            dan{" "}
            <strong className="font-bold text-sky-800 tabular-nums">
              {fmtInt.format(cur.earlyAlertCount)} pesanan ({cur.earlyAlertPct}
              %) pantauan dini &lt; 1 jam
            </strong>{" "}
            (seperti permintaan batal dini konsumen/kendala awal). Sebanyak{" "}
            <strong className="font-bold text-emerald-700 tabular-nums">
              {cur.followedUpPct}% ({fmtInt.format(cur.followedUpCount)} pesanan)
            </strong>{" "}
            telah di-follow-up oleh Anak Toko, AC/AM, atau PIC HO
            {top1 ? (
              <>
                , dengan akar alasan utama{" "}
                <strong className="font-extrabold text-[#00529B]">
                  {top1.grouping} ({top1.pctOfMapped}%)
                </strong>
                {top2 ? (
                  <>
                    {" "}
                    dan{" "}
                    <strong className="font-bold text-slate-900">
                      {top2.grouping} ({top2.pctOfMapped}%)
                    </strong>
                  </>
                ) : null}
                .
              </>
            ) : (
              "."
            )}
          </div>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          onClick={() => onDrilldown({ statusMode: "ALL" })}
          className="cursor-pointer rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Pesanan Pantauan</span>
            <Layers className="h-4 w-4 text-[#00529B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-slate-900 tabular-nums sm:text-3xl">
              {fmtInt.format(cur.totalTickets)}
            </span>
            <span className="text-xs font-semibold text-slate-500">order</span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
            <DeltaBadge value={deltas?.totalTicketsPct} invertGood />
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              Selesai: <strong className="text-emerald-700">{cur.resolvedPct}%</strong>
            </span>
          </div>
        </div>

        <div
          onClick={() => onDrilldown({ statusMode: "OVER_1H" })}
          className="cursor-pointer rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-rose-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Lewat &gt; 1 Jam vs Dini &lt; 1 Jam</span>
            <Clock className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-rose-700 tabular-nums sm:text-3xl">
              {cur.overOneHourPct}%
            </span>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              ({fmtInt.format(cur.overOneHourCount)} &gt; 1 jam)
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
            <DeltaBadge value={deltas?.overOneHourCountPct} invertGood />
            <span className="text-[11px] font-medium text-sky-700 tabular-nums">
              Dini &lt;1j: <strong>{fmtInt.format(cur.earlyAlertCount)}</strong> ({cur.earlyAlertPct}%)
            </span>
          </div>
        </div>

        <div
          onClick={() =>
            onDrilldown(
              cur.unmappedGroupingCount > 0
                ? { grouping: "__UNMAPPED__" }
                : { statusMode: "ALL" }
            )
          }
          className="cursor-pointer rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Cakupan Follow-Up & Grouping</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-emerald-700 tabular-nums sm:text-3xl">
              {cur.followedUpPct}%
            </span>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              ({fmtInt.format(cur.followedUpCount)} direspon)
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
            <DeltaBadge value={deltas?.followedUpPctDiff} suffix=" pt" />
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              Belum Grouping: <strong className="text-amber-700">{fmtInt.format(cur.unmappedGroupingCount)}</strong>
            </span>
          </div>
        </div>

        <div
          onClick={() => onDrilldown({ statusMode: "STUCK" })}
          className="cursor-pointer rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-amber-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Stuck Berulang (&ge; 2 Jam Tarikan)</span>
            <Repeat className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-amber-700 tabular-nums sm:text-3xl">
              {fmtInt.format(cur.repeatedPullCount)}
            </span>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              ({cur.repeatedPullPct}% order)
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
            <DeltaBadge value={deltas?.repeatedPullCountPct} invertGood />
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              Rata-rata muncul: <strong>{cur.avgJamCount}x</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Row 1 Charts: Pareto (8 cols) + Follow-up Source Donut (4 cols) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <BiChartCard
            title="Pareto Alasan Follow-Up (Grouping) — Mengapa Pesanan Masuk Pantauan / Melebihi SLA?"
            subtitle="Klik salah satu batang alasan untuk melihat daftar pesanan, toko, dan cabang terkait secara langsung."
            option={paretoOption}
            height={365}
            empty={pareto.length === 0 && unmapped.count === 0}
            exportFilename={`pareto-alasan-grouping-${data.meta.dateFrom}`}
            onBarOrSliceClick={({ name }) => {
              if (name === "Belum Diisi Grouping") {
                onDrilldown({ grouping: "__UNMAPPED__" });
              } else {
                onDrilldown({ grouping: name });
              }
            }}
            headerRight={
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={includeUnmappedInPareto}
                  onChange={(e) => setIncludeUnmappedInPareto(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#00529B]"
                />
                <span>Sertakan Belum Diisi ({fmtInt.format(unmapped.count)})</span>
              </label>
            }
            footerNote={
              <span>
                Garis putus merah menandai prinsip <strong>Pareto 80%</strong>:
                fokus menyelesaikan kategori sebelum garis mencapai 80% akan
                memangkas mayoritas masalah keterlambatan perusahaan.
              </span>
            }
          />
        </div>

        <div className="xl:col-span-4">
          <BiChartCard
            title="Kontribusi Sumber Respon Follow-Up"
            subtitle="Siapa yang aktif memberikan kepastian status & alasan pesanan?"
            option={sourceDonutOption}
            height={365}
            empty={cur.totalTickets === 0}
            exportFilename={`sumber-respon-followup-${data.meta.dateFrom}`}
            onBarOrSliceClick={({ name }) => {
              const matched = data.groupingAnalysis.responseSource.find(
                (s) => s.label === name
              );
              if (matched) {
                onDrilldown({ source: matched.key });
              }
            }}
            footerNote={
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {data.groupingAnalysis.responseSource.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => onDrilldown({ source: s.key })}
                    className="flex items-center justify-between rounded-md px-1.5 py-0.5 text-left hover:bg-slate-200/60"
                  >
                    <span className="truncate font-medium text-slate-600">
                      {s.label.replace(" (TemPad)", "").replace(" (Sistem SAPA)", "")}
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {fmtInt.format(s.count)}
                    </span>
                  </button>
                ))}
              </div>
            }
          />
        </div>
      </div>

      {/* Row 2 Charts: Grouping x SLA Depth Matrix + Daily Trend */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <BiChartCard
            title="Matriks Alasan (Grouping) × Kedalaman Waktu SLA"
            subtitle="Membedakan alasan yang bersifat kendala dini (< 1 jam) vs keterlambatan berat (> 2 s/d > 12 jam)"
            option={groupingSlaMatrixOption}
            height={350}
            empty={pareto.length === 0}
            exportFilename={`matriks-grouping-vs-sla-${data.meta.dateFrom}`}
          />
        </div>

        <div className="xl:col-span-6">
          <BiChartCard
            title="Tren Harian Volume Deviasi & Dinamika Alasan"
            subtitle="Pantau apakah jumlah pesanan bermasalah dan alasan utamanya membaik dari hari ke hari"
            option={dailyTrendOption}
            height={350}
            empty={data.groupingAnalysis.dailyTrend.length === 0}
            exportFilename={`tren-harian-monitoring-${data.meta.dateFrom}`}
            headerRight={
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setTrendMode("VOLUME")}
                  className={`rounded-md px-2 py-0.5 transition ${
                    trendMode === "VOLUME"
                      ? "bg-white text-[#00529B] shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Volume & Selesai
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMode("GROUPINGS")}
                  className={`rounded-md px-2 py-0.5 transition ${
                    trendMode === "GROUPINGS"
                      ? "bg-white text-[#00529B] shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Top 5 Alasan
                </button>
              </div>
            }
          />
        </div>
      </div>

      {/* Row 3: Req Batal Reasons + Comprehensive Grouping Table */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-4">
          <BiChartCard
            title="Rincian Alasan Pengajuan REQ BATAL"
            subtitle={`Total ${fmtInt.format(cur.reqBatalCount)} pengajuan batal oleh AC/AM (termasuk pembatalan dini konsumen)`}
            option={reqBatalOption}
            height={310}
            empty={data.groupingAnalysis.reqBatalReasons.length === 0}
            emptyMessage="Tidak ada pengajuan REQ BATAL pada filter ini."
            exportFilename={`alasan-req-batal-${data.meta.dateFrom}`}
            onBarOrSliceClick={() => onDrilldown({ statusMode: "REQ_BATAL" })}
            footerNote={
              <div className="flex items-center justify-between">
                <span>
                  Tidak Bisa POD: <strong>{fmtInt.format(cur.tidakBisaPodCount)}</strong>{" "}
                  • DC Belum: <strong>{fmtInt.format(cur.dcBelumCount)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onDrilldown({ statusMode: "REQ_BATAL" })}
                  className="font-bold text-[#00529B] hover:underline"
                >
                  Lihat Semua →
                </button>
              </div>
            }
          />
        </div>

        <div className="xl:col-span-8">
          <section className="flex h-full flex-col rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900">
                  Tabel Rekapitulasi Lengkap Alasan Follow-Up (Grouping)
                </h3>
                <p className="text-xs text-slate-500">
                  Perbandingan porsi, persentase lewat 1 jam, kanal DS/REG, dan
                  tingkat penyelesaian per alasan
                </p>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={tableQuery}
                  onChange={(e) => setTableQuery(e.target.value)}
                  placeholder="Cari nama alasan..."
                  className="h-8 w-52 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#00529B] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-[360px] overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-3 py-2.5">Alasan (Grouping)</th>
                    <th className="px-3 py-2.5 text-right">Pesanan</th>
                    <th className="px-3 py-2.5 text-right">% Porsi</th>
                    <th className="px-3 py-2.5 text-right">Kumulatif</th>
                    <th className="px-3 py-2.5 text-right">&gt; 1 Jam</th>
                    <th className="px-3 py-2.5 text-right">DS / REG</th>
                    <th className="px-3 py-2.5 text-right">% Selesai</th>
                    <th className="px-4 py-2.5 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTablePareto.map((row, idx) => (
                    <tr
                      key={row.grouping}
                      className="transition-colors hover:bg-slate-50/90"
                    >
                      <td className="px-4 py-2.5 font-mono text-[11px] font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">
                        {row.grouping}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                        {fmtInt.format(row.count)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[#00529B] tabular-nums">
                        {row.pctOfMapped}%
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-500 tabular-nums">
                        {row.cumulativePct}%
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <span className="font-semibold text-rose-700">
                          {fmtInt.format(row.overOneHourCount)}
                        </span>{" "}
                        <span className="text-[11px] text-slate-400">
                          ({row.overOneHourPct}%)
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                        {fmtInt.format(row.dsCount)} / {fmtInt.format(row.regCount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-700 tabular-nums">
                        {row.donePct}%
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDrilldown({ grouping: row.grouping })}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#00529B] hover:border-blue-300 hover:bg-blue-50"
                        >
                          <span>Tarik</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))}

                  {unmapped.count > 0 && !tableQuery && (
                    <tr className="bg-amber-50/40">
                      <td className="px-4 py-2.5 text-amber-600">
                        <AlertCircle className="h-3.5 w-3.5" />
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-amber-900">
                        Belum Diisi Grouping (Menunggu Follow-Up)
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-amber-900 tabular-nums">
                        {fmtInt.format(unmapped.count)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-amber-800 tabular-nums">
                        {unmapped.pctOfAll}% total
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-rose-700 tabular-nums">
                        {fmtInt.format(unmapped.overOneHourCount)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                        {fmtInt.format(unmapped.dsCount)} /{" "}
                        {fmtInt.format(unmapped.regCount)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDrilldown({ grouping: "__UNMAPPED__" })}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <span>Tarik</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
