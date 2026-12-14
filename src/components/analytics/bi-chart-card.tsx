"use client";

import { useCallback, useEffect, useRef } from "react";
import * as echarts from "echarts";
import type { ECharts, EChartsOption } from "echarts";
import { Download, Loader2 } from "lucide-react";

interface BiChartCardProps {
  title: string;
  subtitle?: string;
  option: EChartsOption;
  height?: number;
  loading?: boolean;
  empty?: boolean;
  emptyMessage?: string;
  exportFilename?: string;
  headerRight?: React.ReactNode;
  footerNote?: React.ReactNode;
  onBarOrSliceClick?: (params: {
    name: string;
    seriesName?: string;
    value?: unknown;
    dataIndex?: number;
  }) => void;
}

export function BiChartCard({
  title,
  subtitle,
  option,
  height = 340,
  loading = false,
  empty = false,
  emptyMessage = "Tidak ada data pada rentang dan filter yang dipilih.",
  exportFilename,
  headerRight,
  footerNote,
  onBarOrSliceClick,
}: BiChartCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<ECharts | null>(null);
  const clickHandlerRef = useRef(onBarOrSliceClick);

  useEffect(() => {
    clickHandlerRef.current = onBarOrSliceClick;
  }, [onBarOrSliceClick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || empty) {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
      return;
    }

    let chart = chartInstanceRef.current;
    if (!chart) {
      chart = echarts.init(el, undefined, { renderer: "canvas" });
      chartInstanceRef.current = chart;

      chart.on("click", (params) => {
        if (clickHandlerRef.current && typeof params.name === "string") {
          clickHandlerRef.current({
            name: params.name,
            seriesName: params.seriesName,
            value: params.value,
            dataIndex: params.dataIndex,
          });
        }
      });
    }

    chart.setOption(option, { notMerge: true, lazyUpdate: true });

    const ro = new ResizeObserver(() => {
      chartInstanceRef.current?.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
    };
  }, [option, empty]);

  useEffect(() => {
    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
    };
  }, []);

  const handleDownloadPng = useCallback(() => {
    const chart = chartInstanceRef.current;
    if (!chart) return;
    const dataUrl = chart.getDataURL({
      type: "png",
      pixelRatio: 3,
      backgroundColor: "#FFFFFF",
    });
    const safeName = (exportFilename || title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${safeName || "grafik-sapa"}.png`;
    link.click();
  }, [exportFilename, title]);

  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-shadow hover:shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold tracking-tight text-slate-900">
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              {subtitle}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {headerRight}
          {!empty && (
            <button
              type="button"
              onClick={handleDownloadPng}
              title="Unduh gambar grafik resolusi tinggi (PNG) untuk presentasi"
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 print:hidden"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PNG</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative flex-1 px-4 py-3">
        {loading ? (
          <div
            style={{ height }}
            className="flex flex-col items-center justify-center gap-2 text-xs font-medium text-slate-400"
          >
            <Loader2 className="h-6 w-6 animate-spin text-[#00529B]" />
            <span>Menyiapkan visualisasi data...</span>
          </div>
        ) : empty ? (
          <div
            style={{ height }}
            className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 text-center text-xs font-medium text-slate-500"
          >
            {emptyMessage}
          </div>
        ) : (
          <div
            ref={containerRef}
            style={{ height, width: "100%" }}
            className="select-none"
          />
        )}
      </div>

      {footerNote ? (
        <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-[11.5px] text-slate-500">
          {footerNote}
        </div>
      ) : null}
    </section>
  );
}
