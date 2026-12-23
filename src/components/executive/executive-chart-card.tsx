"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as echarts from "echarts";
import type { ECharts, EChartsOption } from "echarts";
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";

export interface ExecutiveChartCardProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  option: EChartsOption;
  textSummary: string;
  exportFilename?: string;
  height?: number;
  loading?: boolean;
  empty?: boolean;
  emptyMessage?: string;
  controls?: React.ReactNode;
  footerNote?: React.ReactNode;
  onChartClick?: (params: {
    name: string;
    seriesName?: string;
    value?: unknown;
  }) => void;
}

/**
 * Merender grafik ECharts ke dalam canvas komposit bergaya slide presentasi
 * lengkap dengan header judul, subjudul, badge tanggal/filter, dan watermark waktu WIB.
 */
async function buildBrandedChartBlob(params: {
  chart: ECharts;
  title: string;
  subtitle?: string;
  badgeText?: string;
}): Promise<{ blob: Blob; dataUrl: string }> {
  const { chart, title, subtitle, badgeText } = params;
  const chartDataUrl = chart.getDataURL({
    type: "png",
    pixelRatio: 2,
    backgroundColor: "#FFFFFF",
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new window.Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = chartDataUrl;
  });

  const padX = 44;
  const headerH = subtitle ? 116 : 92;
  const footerH = 44;
  const width = Math.max(img.width + padX * 2, 920);
  const height = headerH + img.height + footerH + 16;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const res = await fetch(chartDataUrl);
    return { blob: await res.blob(), dataUrl: chartDataUrl };
  }

  // Background putih bersih
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Accent bar atas (Alfamart Blue / Red / Yellow)
  ctx.fillStyle = "#00529B";
  ctx.fillRect(0, 0, width * 0.55, 10);
  ctx.fillStyle = "#E31E24";
  ctx.fillRect(width * 0.55, 0, width * 0.3, 10);
  ctx.fillStyle = "#FFD100";
  ctx.fillRect(width * 0.85, 0, width * 0.15, 10);

  // Title
  ctx.fillStyle = "#0F172A";
  ctx.font = "800 28px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(title, padX, 54);

  // Subtitle
  if (subtitle) {
    ctx.fillStyle = "#475569";
    ctx.font = "600 18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(subtitle, padX, 86);
  }

  // Badge kanan atas (Tanggal / Scope)
  if (badgeText) {
    ctx.font = "700 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    const textW = ctx.measureText(badgeText).width;
    const pillW = textW + 28;
    const pillH = 34;
    const pillX = width - padX - pillW;
    const pillY = 28;
    ctx.fillStyle = "#EFF6FF";
    ctx.strokeStyle = "#BFDBFE";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#00529B";
    ctx.fillText(badgeText, pillX + 14, pillY + 23);
  }

  // Divider tipis
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, headerH - 8);
  ctx.lineTo(width - padX, headerH - 8);
  ctx.stroke();

  // Gambar chart ECharts di tengah
  const chartX = Math.round((width - img.width) / 2);
  ctx.drawImage(img, chartX, headerH);

  // Footer timestamp WIB
  const wibStamp = new Date().toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  ctx.fillStyle = "#64748B";
  ctx.font = "600 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(
    `Command Center HO SAPA • Alfamart × AlfaGift`,
    padX,
    height - 18
  );
  const rightStamp = `Dicetak ${wibStamp} WIB`;
  const stampW = ctx.measureText(rightStamp).width;
  ctx.fillText(rightStamp, width - padX - stampW, height - 18);

  const finalDataUrl = canvas.toDataURL("image/png");
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Gagal membuat PNG"));
    }, "image/png");
  });

  return { blob, dataUrl: finalDataUrl };
}

export function ExecutiveChartCard({
  title,
  subtitle,
  badgeText,
  option,
  textSummary,
  exportFilename,
  height = 340,
  loading = false,
  empty = false,
  emptyMessage = "Tidak ada data pada filter yang dipilih.",
  controls,
  footerNote,
  onChartClick,
}: ExecutiveChartCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const clickHandlerRef = useRef(onChartClick);

  const [copiedImg, setCopiedImg] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);

  useEffect(() => {
    clickHandlerRef.current = onChartClick;
  }, [onChartClick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || empty) {
      if (chartRef.current) {
        chartRef.current.dispose();
        chartRef.current = null;
      }
      return;
    }

    let chart = chartRef.current;
    if (!chart) {
      chart = echarts.init(el, undefined, { renderer: "canvas" });
      chartRef.current = chart;
      chart.on("click", (params) => {
        if (clickHandlerRef.current && typeof params.name === "string") {
          clickHandlerRef.current({
            name: params.name,
            seriesName: params.seriesName,
            value: params.value,
          });
        }
      });
    }

    chart.setOption(option, { notMerge: true, lazyUpdate: true });

    const ro = new ResizeObserver(() => {
      chartRef.current?.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
    };
  }, [option, empty]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        chartRef.current.dispose();
        chartRef.current = null;
      }
    };
  }, []);

  const flashToast = useCallback((msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => setActionToast(null), 2400);
  }, []);

  const handleDownloadPng = useCallback(async () => {
    const chart = chartRef.current;
    if (!chart) return;
    setExportBusy(true);
    try {
      const { dataUrl } = await buildBrandedChartBlob({
        chart,
        title,
        subtitle,
        badgeText,
      });
      const safeName = (exportFilename || title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `${safeName || "grafik-management"}.png`;
      link.click();
      flashToast("PNG resolusi tinggi berhasil diunduh!");
    } catch {
      flashToast("Gagal mengunduh gambar grafik.");
    } finally {
      setExportBusy(false);
    }
  }, [title, subtitle, badgeText, exportFilename, flashToast]);

  const handleCopyImage = useCallback(async () => {
    const chart = chartRef.current;
    if (!chart) return;
    setExportBusy(true);
    try {
      const { blob, dataUrl } = await buildBrandedChartBlob({
        chart,
        title,
        subtitle,
        badgeText,
      });
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof ClipboardItem !== "undefined"
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
        setCopiedImg(true);
        flashToast("Gambar grafik disalin! Langsung Ctrl+V / Paste ke WA atau PPT.");
        window.setTimeout(() => setCopiedImg(false), 2200);
      } else {
        // Fallback otomatis download jika browser belum mendukung clipboard image
        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = `${(exportFilename || "grafik").toLowerCase()}.png`;
        link.click();
        flashToast("Browser membatasi salin gambar — otomatis diunduh PNG.");
      }
    } catch {
      flashToast("Izin clipboard gambar ditolak — gunakan tombol Download PNG.");
    } finally {
      setExportBusy(false);
    }
  }, [title, subtitle, badgeText, exportFilename, flashToast]);

  const handleCopyText = useCallback(async () => {
    if (!textSummary.trim()) return;
    try {
      await navigator.clipboard.writeText(textSummary);
      setCopiedText(true);
      flashToast("Ringkasan teks detail berhasil disalin!");
      window.setTimeout(() => setCopiedText(false), 2200);
    } catch {
      flashToast("Gagal menyalin teks ke clipboard.");
    }
  }, [textSummary, flashToast]);

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[4px_4px_0px_#18181B]">
      {/* Header Grafik + Tombol Ekspor */}
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b-2 border-zinc-900 bg-gradient-to-r from-slate-50 via-white to-blue-50/40 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-black tracking-tight text-zinc-900">
              {title}
            </h3>
            {badgeText && (
              <span className="rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-extrabold text-[#00529B]">
                {badgeText}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {!empty && (
            <>
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => void handleCopyImage()}
                title="Salin gambar grafik langsung ke clipboard (tinggal Paste ke WhatsApp / PowerPoint)"
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#00529B] px-2 text-[11px] font-black text-white hover:bg-[#003F7A] disabled:opacity-50"
              >
                {copiedImg ? (
                  <Check className="h-3 w-3 text-[#FFD100]" />
                ) : (
                  <ImageIcon className="h-3 w-3" />
                )}
                <span>{copiedImg ? "Disalin!" : "Salin Gambar"}</span>
              </button>

              <button
                type="button"
                disabled={exportBusy}
                onClick={() => void handleDownloadPng()}
                title="Download gambar grafik PNG resolusi tinggi"
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2 text-[11px] font-black text-zinc-900 hover:bg-[#FFF8D6] disabled:opacity-50"
              >
                <Download className="h-3 w-3" />
                <span>PNG</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void handleCopyText()}
            title="Salin detail angka & rincian grafik dalam format teks siap kirim WA"
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2 text-[11px] font-black text-zinc-900 hover:bg-amber-300"
          >
            {copiedText ? (
              <Check className="h-3 w-3 text-emerald-800" />
            ) : (
              <FileText className="h-3 w-3" />
            )}
            <span>{copiedText ? "Tersalin!" : "Salin Teks"}</span>
          </button>
        </div>
      </div>

      {/* Bar Kustomisasi Grafik (Tipe, Metrik, Top N, Label) */}
      {controls && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/90 px-4 py-2">
          {controls}
        </div>
      )}

      {actionToast && (
        <div className="flex items-center gap-1.5 border-b border-emerald-200 bg-emerald-50 px-4 py-1.5 text-[11px] font-extrabold text-emerald-900">
          <Copy className="h-3 w-3 text-emerald-700" />
          <span>{actionToast}</span>
        </div>
      )}

      {/* Area Grafik ECharts */}
      <div className="relative flex-1 px-3 py-2.5">
        {loading ? (
          <div
            style={{ height }}
            className="flex flex-col items-center justify-center gap-2 text-xs font-bold text-zinc-400"
          >
            <Loader2 className="h-6 w-6 animate-spin text-[#00529B]" />
            <span>Menyiapkan grafik eksekutif...</span>
          </div>
        ) : empty ? (
          <div
            style={{ height }}
            className="flex items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 px-6 text-center text-xs font-bold text-zinc-500"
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

      {footerNote && (
        <div className="border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-[11px] font-semibold text-zinc-600">
          {footerNote}
        </div>
      )}
    </section>
  );
}
