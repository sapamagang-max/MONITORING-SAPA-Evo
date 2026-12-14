"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import {
  Building2,
  ExternalLink,
  GitCompareArrows,
  Search,
  Store,
  UserCheck,
} from "lucide-react";
import { BiChartCard } from "@/components/analytics/bi-chart-card";
import type {
  AnalyticsOverviewResponse,
  DrilldownPresetFilter,
} from "@/types/analytics";

interface TabRegionalChannelProps {
  data: AnalyticsOverviewResponse;
  onDrilldown: (preset: DrilldownPresetFilter) => void;
}

const fmtInt = new Intl.NumberFormat("id-ID");

export function TabRegionalChannel({
  data,
  onDrilldown,
}: TabRegionalChannelProps) {
  const { channelSplit, slaDistribution, regionComparison, branchLeaderboard } =
    data.regionalAndChannel;

  const [selectedCompareBranches, setSelectedCompareBranches] = useState<
    string[]
  >([]);
  const [branchSearch, setBranchSearch] = useState("");
  const [subTab, setSubTab] = useState<"BRANCHES" | "STORES" | "ACS">(
    "BRANCHES"
  );

  const activeComparedBranches = useMemo(() => {
    if (selectedCompareBranches.length > 0) {
      return branchLeaderboard.filter((b) =>
        selectedCompareBranches.includes(b.cabang)
      );
    }
    return branchLeaderboard.slice(0, 4);
  }, [branchLeaderboard, selectedCompareBranches]);

  function toggleCompareBranch(cabang: string) {
    setSelectedCompareBranches((prev) => {
      if (prev.includes(cabang)) {
        return prev.filter((c) => c !== cabang);
      }
      if (prev.length >= 5) {
        return [...prev.slice(1), cabang];
      }
      return [...prev, cabang];
    });
  }

  // 1. SLA 7-Tier Distribution (DS vs REG)
  const slaChartOption = useMemo<EChartsOption>(() => {
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: {
        top: 0,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 38, left: 48, right: 48, bottom: 38 },
      xAxis: {
        type: "category",
        data: slaDistribution.map((s) => s.sla),
        axisLabel: { color: "#1E293B", fontSize: 11, fontWeight: 600 },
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
          name: "% Follow-Up",
          min: 0,
          max: 100,
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#475569", fontSize: 11, formatter: "{value}%" },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Tipe DS (Drop Store)",
          type: "bar",
          stack: "tipe",
          barMaxWidth: 34,
          itemStyle: { color: "#00529B" },
          data: slaDistribution.map((s) => s.dsCount),
        },
        {
          name: "Tipe REG (Reguler)",
          type: "bar",
          stack: "tipe",
          barMaxWidth: 34,
          itemStyle: { color: "#38BDF8", borderRadius: [5, 5, 0, 0] },
          data: slaDistribution.map((s) => s.regCount),
        },
        {
          name: "% Sudah Follow-Up",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          itemStyle: { color: "#059669" },
          lineStyle: { width: 2.5, color: "#059669" },
          data: slaDistribution.map((s) => s.followedUpPct),
        },
      ],
    };
  }, [slaDistribution]);

  // 2. Region Comparison Chart
  const regionChartOption = useMemo<EChartsOption>(() => {
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
      legend: {
        top: 0,
        textStyle: { color: "#475569", fontSize: 11 },
      },
      grid: { top: 38, left: 48, right: 48, bottom: 38 },
      xAxis: {
        type: "category",
        data: regionComparison.map((r) => r.region),
        axisLabel: { color: "#1E293B", fontSize: 11, fontWeight: 600 },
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
          name: "Rasio %",
          min: 0,
          max: 100,
          nameTextStyle: { color: "#64748B", fontSize: 11 },
          axisLabel: { color: "#475569", fontSize: 11, formatter: "{value}%" },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Total Pantauan",
          type: "bar",
          barMaxWidth: 28,
          itemStyle: { color: "#0284C7", borderRadius: [4, 4, 0, 0] },
          data: regionComparison.map((r) => r.total),
        },
        {
          name: "Melewati > 1 Jam",
          type: "bar",
          barMaxWidth: 28,
          itemStyle: { color: "#DC2626", borderRadius: [4, 4, 0, 0] },
          data: regionComparison.map((r) => r.overOneHourCount),
        },
        {
          name: "% Selesai",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          itemStyle: { color: "#059669" },
          lineStyle: { width: 2.5, color: "#059669" },
          data: regionComparison.map((r) => r.resolvedPct),
        },
      ],
    };
  }, [regionComparison]);

  const filteredBranches = useMemo(() => {
    const q = branchSearch.trim().toLowerCase();
    if (!q) return branchLeaderboard;
    return branchLeaderboard.filter(
      (b) =>
        b.cabang.toLowerCase().includes(q) ||
        b.region.toLowerCase().includes(q) ||
        b.pic.toLowerCase().includes(q)
    );
  }, [branchLeaderboard, branchSearch]);

  const { ds, reg } = channelSplit;

  return (
    <div className="space-y-6">
      {/* DS vs REG Head-to-Head Executive Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[
          {
            item: ds,
            title: "Kanal DS (Drop Store / Pengiriman Cepat)",
            accent: "border-l-4 border-l-[#00529B]",
            badge: "bg-blue-50 text-[#00529B] border-blue-200",
          },
          {
            item: reg,
            title: "Kanal REG (Toko Reguler)",
            accent: "border-l-4 border-l-sky-500",
            badge: "bg-sky-50 text-sky-800 border-sky-200",
          },
        ].map(({ item, title, accent, badge }) => (
          <div
            key={item.tipe}
            onClick={() => onDrilldown({ tipe: item.tipe })}
            className={`cursor-pointer rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:shadow-sm ${accent}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${badge}`}
              >
                {item.pct}% dari total ({fmtInt.format(item.total)} order)
              </span>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-3 text-center">
              <div className="rounded-xl bg-slate-50 px-2.5 py-2">
                <div className="text-[11px] font-medium text-slate-500">
                  &gt; 1 Jam
                </div>
                <div className="mt-0.5 text-base font-extrabold text-rose-700 tabular-nums">
                  {item.overOneHourPct}%
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  {fmtInt.format(item.overOneHourCount)}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 px-2.5 py-2">
                <div className="text-[11px] font-medium text-slate-500">
                  Follow-Up
                </div>
                <div className="mt-0.5 text-base font-extrabold text-[#00529B] tabular-nums">
                  {item.followedUpPct}%
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  {fmtInt.format(item.followedUpCount)}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 px-2.5 py-2">
                <div className="text-[11px] font-medium text-slate-500">
                  % Selesai
                </div>
                <div className="mt-0.5 text-base font-extrabold text-emerald-700 tabular-nums">
                  {item.resolvedPct}%
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  {fmtInt.format(item.resolvedCount)}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 px-2.5 py-2">
                <div className="text-[11px] font-medium text-slate-500">
                  Req Batal
                </div>
                <div className="mt-0.5 text-base font-extrabold text-violet-700 tabular-nums">
                  {fmtInt.format(item.reqBatalCount)}
                </div>
                <div className="text-[10.5px] text-slate-400 tabular-nums">
                  Stuck: {fmtInt.format(item.stuckCount)}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span className="truncate">
                Alasan tertinggi:{" "}
                <strong className="text-slate-800">
                  {item.topGrouping || "Belum ada"}
                </strong>
              </span>
              <span className="shrink-0 font-semibold text-[#00529B]">
                Tarik Data {item.tipe} →
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row: SLA 7-Tier + Regional Comparison */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <BiChartCard
            title="Distribusi 7 Tingkat SLA (DS vs REG) & Rasio Follow-Up"
            subtitle="Tingkat 1–3 (< 1 jam) adalah pantauan dini/pembatalan awal; Tingkat 4–7 telah melewati target 1 jam perusahaan"
            option={slaChartOption}
            height={340}
            empty={data.kpis.current.totalTickets === 0}
            exportFilename={`distribusi-7-sla-${data.meta.dateFrom}`}
            onBarOrSliceClick={({ name }) => onDrilldown({ sla: name })}
          />
        </div>

        <div className="xl:col-span-6">
          <BiChartCard
            title="Perbandingan Beban Pantauan & Penyelesaian Antar Region"
            subtitle="Klik batang Region untuk menyaring dan menelusuri data pesanan di region tersebut"
            option={regionChartOption}
            height={340}
            empty={regionComparison.length === 0}
            exportFilename={`perbandingan-region-${data.meta.dateFrom}`}
            onBarOrSliceClick={({ name }) => {
              if (name !== "Tanpa Region") {
                onDrilldown({ region: name });
              }
            }}
          />
        </div>
      </div>

      {/* Side-by-Side Branch Comparator */}
      {activeComparedBranches.length > 0 && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="h-4 w-4 text-[#00529B]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Komparasi Berdampingan Antar Cabang (
                  {selectedCompareBranches.length > 0
                    ? `${selectedCompareBranches.length} cabang dipilih`
                    : "Top 4 Cabang — centang cabang di tabel bawah untuk membandingkan pilihan Anda"}
                  )
                </h3>
              </div>
            </div>
            {selectedCompareBranches.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCompareBranches([])}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Reset Pilihan
              </button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            {activeComparedBranches.map((b) => (
              <div
                key={b.cabang}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-slate-900">
                      {b.cabang}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {b.region} {b.pic ? `• PIC ${b.pic}` : ""}
                    </div>
                  </div>
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold text-[#00529B] shadow-2xs tabular-nums">
                    {fmtInt.format(b.total)}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-[11.5px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Lewat &gt; 1 Jam</span>
                    <span className="font-bold text-rose-700 tabular-nums">
                      {b.overOneHourPct}% ({fmtInt.format(b.overOneHourCount)})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Sudah Follow-Up</span>
                    <span className="font-bold text-[#00529B] tabular-nums">
                      {b.followedUpPct}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">% Selesai</span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {b.resolvedPct}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">DS / REG</span>
                    <span className="font-semibold text-slate-700 tabular-nums">
                      {fmtInt.format(b.dsCount)} / {fmtInt.format(b.regCount)}
                    </span>
                  </div>
                  <div className="pt-1 text-[11px] text-slate-600">
                    Top Alasan:{" "}
                    <strong className="text-slate-900">
                      {b.topGrouping || "—"}
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Multi-View Leaderboard: Cabang / Top 25 Toko / Top 25 AC */}
      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubTab("BRANCHES")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                subTab === "BRANCHES"
                  ? "bg-[#00529B] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Seluruh Cabang ({branchLeaderboard.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab("STORES")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                subTab === "STORES"
                  ? "bg-[#00529B] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              <span>Top 25 Toko Deviasi Tertinggi</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab("ACS")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                subTab === "ACS"
                  ? "bg-[#00529B] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Top 25 Area Coordinator (AC)</span>
            </button>
          </div>

          {subTab === "BRANCHES" && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={branchSearch}
                onChange={(e) => setBranchSearch(e.target.value)}
                placeholder="Cari cabang / region / PIC..."
                className="h-8 w-56 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#00529B] focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="max-h-[420px] overflow-auto">
          {subTab === "BRANCHES" && (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5">Banding</th>
                  <th className="px-3 py-2.5">Cabang</th>
                  <th className="px-3 py-2.5">Region / PIC</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5 text-right">&gt; 1 Jam</th>
                  <th className="px-3 py-2.5 text-right">% Follow-Up</th>
                  <th className="px-3 py-2.5 text-right">% Selesai</th>
                  <th className="px-3 py-2.5">Alasan Dominan</th>
                  <th className="px-4 py-2.5 text-right">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBranches.map((b) => {
                  const checked = selectedCompareBranches.includes(b.cabang);
                  return (
                    <tr key={b.cabang} className="hover:bg-slate-50/90">
                      <td className="px-4 py-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCompareBranch(b.cabang)}
                          aria-label={`Bandingkan cabang ${b.cabang}`}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#00529B]"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-900">
                        {b.cabang}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {b.region} {b.pic ? `• ${b.pic}` : ""}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                        {fmtInt.format(b.total)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-rose-700 tabular-nums">
                        {b.overOneHourPct}% ({fmtInt.format(b.overOneHourCount)})
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[#00529B] tabular-nums">
                        {b.followedUpPct}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-700 tabular-nums">
                        {b.resolvedPct}%
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {b.topGrouping || "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDrilldown({ cabang: b.cabang })}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#00529B] hover:border-blue-300 hover:bg-blue-50"
                        >
                          <span>Tarik</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {subTab === "STORES" && (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-3 py-2.5">Kode & Nama Toko</th>
                  <th className="px-3 py-2.5">Cabang / Tipe</th>
                  <th className="px-3 py-2.5">Nama AC</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5 text-right">&gt; 1 Jam</th>
                  <th className="px-3 py-2.5 text-right">% Follow-Up</th>
                  <th className="px-3 py-2.5">Alasan Dominan</th>
                  <th className="px-4 py-2.5 text-right">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.regionalAndChannel.topStores.map((st, idx) => (
                  <tr key={st.kodeToko} className="hover:bg-slate-50/90">
                    <td className="px-4 py-2.5 font-mono text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono font-bold text-[#00529B]">
                        {st.kodeToko}
                      </span>{" "}
                      <span className="font-semibold text-slate-900">
                        {st.namaToko}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {st.cabang} • <strong>{st.tipe}</strong>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {st.namaAc || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                      {fmtInt.format(st.total)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-rose-700 tabular-nums">
                      {fmtInt.format(st.overOneHourCount)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#00529B] tabular-nums">
                      {st.followedUpPct}%
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {st.topGrouping || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onDrilldown({ search: st.kodeToko })}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#00529B] hover:border-blue-300 hover:bg-blue-50"
                      >
                        <span>Tarik</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {subTab === "ACS" && (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-3 py-2.5">Nama AC</th>
                  <th className="px-3 py-2.5">Cabang</th>
                  <th className="px-3 py-2.5 text-right">Total Pantauan</th>
                  <th className="px-3 py-2.5 text-right">&gt; 1 Jam</th>
                  <th className="px-3 py-2.5 text-right">Rasio Follow-Up</th>
                  <th className="px-3 py-2.5 text-right">Req Batal</th>
                  <th className="px-3 py-2.5">Alasan Dominan</th>
                  <th className="px-4 py-2.5 text-right">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.regionalAndChannel.topAcs.map((ac, idx) => (
                  <tr key={`${ac.namaAc}-${idx}`} className="hover:bg-slate-50/90">
                    <td className="px-4 py-2.5 font-mono text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-900">
                      {ac.namaAc}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{ac.cabang}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                      {fmtInt.format(ac.total)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-rose-700 tabular-nums">
                      {fmtInt.format(ac.overOneHourCount)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#00529B] tabular-nums">
                      {ac.followedUpPct}% ({fmtInt.format(ac.followedUpCount)})
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-violet-700 tabular-nums">
                      {fmtInt.format(ac.reqBatalCount)}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {ac.topGrouping || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onDrilldown({ search: ac.namaAc })}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#00529B] hover:border-blue-300 hover:bg-blue-50"
                      >
                        <span>Tarik</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
