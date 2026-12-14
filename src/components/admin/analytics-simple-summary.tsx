"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  UploadCloud,
} from "lucide-react";
import type {
  AnalyticsOverviewResponse,
  PicUploadAnalyticsResponse,
} from "@/types/analytics";

const fmtInt = new Intl.NumberFormat("id-ID");

function todayWibIso(): string {
  const wib = new Date(Date.now() + 7 * 3600 * 1000);
  return wib.toISOString().slice(0, 10);
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

export function AnalyticsSimpleSummary() {
  const [overview, setOverview] = useState<AnalyticsOverviewResponse | null>(
    null
  );
  const [picUploads, setPicUploads] =
    useState<PicUploadAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const dateTo = todayWibIso();
    const dateFrom = shiftIsoDate(dateTo, -6);

    Promise.all([
      fetch(
        `/api/analytics/overview?dateFrom=${dateFrom}&dateTo=${dateTo}&compare=0`,
        { cache: "no-store" }
      )
        .then((r) => r.json())
        .catch(() => null),
      fetch(`/api/analytics/pic-uploads?dateFrom=${dateFrom}&dateTo=${dateTo}`, {
        cache: "no-store",
      })
        .then((r) => r.json())
        .catch(() => null),
    ]).then(([ov, pu]) => {
      if (!active) return;
      if (ov?.ok) setOverview(ov as AnalyticsOverviewResponse);
      if (pu?.ok) setPicUploads(pu as PicUploadAnalyticsResponse);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const cur = overview?.kpis.current;
  const topGroupings = overview?.groupingAnalysis.pareto.slice(0, 5) ?? [];
  const topPics = picUploads?.picLeaderboard.slice(0, 5) ?? [];

  return (
    <section className="rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[4px_4px_0px_#18181B] sm:p-5">
      {/* Header + Tombol Masuk Detail /analytics */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-zinc-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-zinc-900 sm:text-lg">
                Ringkasan Simpel Analytics &amp; Laporan
              </h2>
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#00529B]">
                7 Hari Terakhir
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-zinc-600">
              Gambaran cepat alasan keterlambatan (Grouping), follow-up, dan
              kepatuhan upload PIC. Buka portal penuh untuk grafik interaktif &amp;
              penarikan data.
            </p>
          </div>
        </div>

        <Link
          href="/analytics/"
          prefetch={false}
          className="inline-flex h-10 items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#00529B] px-4 text-xs font-black text-white shadow-[3px_3px_0px_#18181B] transition hover:bg-[#003F7D] sm:text-sm"
        >
          <span>Buka Detail Analytics &amp; Laporan</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs font-bold text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#00529B]" />
          <span>Memuat ringkasan analytics 7 hari terakhir...</span>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* 4 KPI Simpel */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
                <span>Total Pantauan (7 Hari)</span>
                <Layers className="h-3.5 w-3.5 text-[#00529B]" />
              </div>
              <div className="mt-1 text-xl font-black text-zinc-900 tabular-nums sm:text-2xl">
                {fmtInt.format(cur?.totalTickets ?? 0)}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-emerald-700 tabular-nums">
                Selesai: {cur?.resolvedPct ?? 0}%
              </div>
            </div>

            <div className="rounded-xl border-2 border-zinc-900 bg-rose-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-600">
                <span>Lewat &gt; 1 Jam</span>
                <Clock className="h-3.5 w-3.5 text-rose-600" />
              </div>
              <div className="mt-1 text-xl font-black text-rose-700 tabular-nums sm:text-2xl">
                {cur?.overOneHourPct ?? 0}%
              </div>
              <div className="mt-1 text-[11px] font-semibold text-zinc-600 tabular-nums">
                {fmtInt.format(cur?.overOneHourCount ?? 0)} order • Dini &lt;1j:{" "}
                {cur?.earlyAlertPct ?? 0}%
              </div>
            </div>

            <div className="rounded-xl border-2 border-zinc-900 bg-emerald-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-600">
                <span>Sudah Follow-Up</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <div className="mt-1 text-xl font-black text-emerald-800 tabular-nums sm:text-2xl">
                {cur?.followedUpPct ?? 0}%
              </div>
              <div className="mt-1 text-[11px] font-semibold text-zinc-600 tabular-nums">
                Ter-grouping: {cur?.mappedGroupingPct ?? 0}%
              </div>
            </div>

            <div className="rounded-xl border-2 border-zinc-900 bg-sky-50/70 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-600">
                <span>Kepatuhan Upload PIC</span>
                <UploadCloud className="h-3.5 w-3.5 text-[#00529B]" />
              </div>
              <div className="mt-1 text-xl font-black text-[#00529B] tabular-nums sm:text-2xl">
                {picUploads?.summary.teamCompliancePct ?? 0}%
              </div>
              <div className="mt-1 text-[11px] font-semibold text-zinc-600 tabular-nums">
                {fmtInt.format(picUploads?.summary.totalUploadSessions ?? 0)} sesi
                tarikan
              </div>
            </div>
          </div>

          {/* 2 Kolom Ringkas: Top 5 Alasan Grouping & Top 5 Kepatuhan Upload PIC */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wide text-zinc-800">
                  Top 5 Alasan Follow-Up (Grouping)
                </h3>
                <Link
                  href="/analytics/"
                  prefetch={false}
                  className="text-[11px] font-bold text-[#00529B] hover:underline"
                >
                  Lihat Grafik Pareto →
                </Link>
              </div>
              {topGroupings.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-400">
                  Belum ada data grouping pada 7 hari terakhir.
                </p>
              ) : (
                <div className="space-y-2">
                  {topGroupings.map((g, i) => (
                    <div key={g.grouping} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-bold text-zinc-800">
                          {i + 1}. {g.grouping}
                        </span>
                        <span className="shrink-0 font-mono font-bold text-[#00529B] tabular-nums">
                          {fmtInt.format(g.count)} ({g.pctOfMapped}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                        <div
                          className="h-full rounded-full bg-[#00529B]"
                          style={{ width: `${Math.min(100, g.pctOfMapped)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wide text-zinc-800">
                  Rekap Singkat Upload PIC
                </h3>
                <Link
                  href="/analytics/"
                  prefetch={false}
                  className="text-[11px] font-bold text-[#00529B] hover:underline"
                >
                  Lihat Rapor Lengkap →
                </Link>
              </div>
              {topPics.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-400">
                  Belum ada aktivitas upload PIC pada 7 hari terakhir.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200/80">
                  {topPics.map((p) => (
                    <div
                      key={p.nama}
                      className="flex items-center justify-between py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-zinc-900">
                          {p.nama}
                        </span>
                        {p.regionLabel ? (
                          <span className="ml-1.5 text-[11px] text-zinc-500">
                            ({p.regionLabel})
                          </span>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-2 tabular-nums">
                        <span className="font-semibold text-zinc-600">
                          {p.totalUploadSessions}x upload
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-800">
                          {p.compliancePct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
