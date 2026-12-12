import type { DailyShiftAuditRow } from "@/types/database";

export interface ScheduleCalendarMemberSummary {
  nama: string;
  kategori: string;
  pagiCount: number;
  siangCount: number;
}

export interface ScheduleCalendarExportInput {
  month: string;
  dailyRows: DailyShiftAuditRow[];
  highlightPic?: string | null;
}

const WEEKDAY_HEADERS = [
  "SENIN",
  "SELASA",
  "RABU",
  "KAMIS",
  "JUMAT",
  "SABTU",
  "MINGGU",
] as const;

function formatMonthTitleIndo(ym: string): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return ym;
  const d = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

/**
 * Returns 0 for Monday (Senin) ... 6 for Sunday (Minggu).
 */
export function getMondayFirstWeekdayIndex(dateStr: string): number {
  const [yStr, mStr, dStr] = dateStr.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || !m || !d) return 0;
  const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 6) % 7;
}

export function buildCalendarWeeks(
  dailyRows: DailyShiftAuditRow[]
): Array<Array<DailyShiftAuditRow | null>> {
  if (dailyRows.length === 0) return [];
  const firstOffset = getMondayFirstWeekdayIndex(dailyRows[0].tanggal);
  const cells: Array<DailyShiftAuditRow | null> = [];
  for (let i = 0; i < firstOffset; i += 1) {
    cells.push(null);
  }
  for (const row of dailyRows) {
    cells.push(row);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const weeks: Array<Array<DailyShiftAuditRow | null>> = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function summarizePicsFromDailyRows(
  dailyRows: DailyShiftAuditRow[]
): Array<{ nama: string; pagi: number; siang: number; total: number }> {
  const map = new Map<string, { pagi: number; siang: number }>();
  for (const day of dailyRows) {
    if (day.pagiPic?.trim()) {
      const k = day.pagiPic.trim().toUpperCase();
      const cur = map.get(k) ?? { pagi: 0, siang: 0 };
      cur.pagi += 1;
      map.set(k, cur);
    }
    if (day.siangPic?.trim()) {
      const k = day.siangPic.trim().toUpperCase();
      const cur = map.get(k) ?? { pagi: 0, siang: 0 };
      cur.siang += 1;
      map.set(k, cur);
    }
  }
  return Array.from(map.entries())
    .map(([nama, c]) => ({
      nama,
      pagi: c.pagi,
      siang: c.siang,
      total: c.pagi + c.siang,
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama));
}

export async function renderScheduleCalendarPngBlob(
  input: ScheduleCalendarExportInput
): Promise<Blob> {
  const { month, dailyRows, highlightPic } = input;
  const weeks = buildCalendarWeeks(dailyRows);
  const weekCount = Math.max(weeks.length, 1);
  const picTotals = summarizePicsFromDailyRows(dailyRows);
  const highlightUpper =
    highlightPic && highlightPic !== "ALL"
      ? highlightPic.trim().toUpperCase()
      : null;

  // Ultra-HD 4:3-ish calendar canvas (logical 1680px * scale 2 = 3360px wide!)
  // Aspect ratio stays WhatsApp-friendly so mobile WhatsApp compression preserves crisp text.
  const scale = 2;
  const padX = 36;
  const padY = 32;
  const colGap = 12;
  const rowGap = 12;
  const cellW = 220;
  const cellH = 148;
  const gridW = cellW * 7 + colGap * 6; // 1612px
  const width = gridW + padX * 2; // 1684px

  const headerH = 112;
  const weekdayBarH = 44;
  const gridH = weekCount * cellH + (weekCount - 1) * rowGap;

  // Footer chips layout calculation (5 chips per row)
  const chipsPerRow = 5;
  const summaryRows =
    picTotals.length > 0 ? Math.ceil(picTotals.length / chipsPerRow) : 0;
  const summarySectionH =
    summaryRows > 0 ? 44 + summaryRows * 44 + 16 : 36;

  const height =
    padY +
    headerH +
    18 +
    weekdayBarH +
    12 +
    gridH +
    24 +
    summarySectionH +
    padY;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D tidak didukung browser ini.");
  }

  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Clean soft canvas background
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(0, 0, width, height);

  const fontFamily = '"Segoe UI", "Inter", system-ui, -apple-system, sans-serif';

  // 1. Header Card
  drawRoundedRect(ctx, padX, padY, gridW, headerH, 20);
  ctx.fillStyle = "#0F172A";
  ctx.fill();

  // Accent bar on left of header
  drawRoundedRect(ctx, padX + 20, padY + 22, 8, headerH - 44, 4);
  ctx.fillStyle = "#FFD100";
  ctx.fill();

  // Title & Month
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#94A3B8";
  ctx.font = `700 15px ${fontFamily}`;
  ctx.fillText(
    "HO MONITORING SAPA  •  JADWAL PIKET HARIAN (2 SHIFT)",
    padX + 44,
    padY + 34
  );

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 32px ${fontFamily}`;
  const titleText = `JADWAL UPLOAD DATA — ${formatMonthTitleIndo(month).toUpperCase()}`;
  ctx.fillText(titleText, padX + 44, padY + 74, gridW - 520);

  // Legend pills on right side of header
  const legendY = padY + 34;
  const pillH = 44;

  // Pagi legend
  const pagiLegendW = 210;
  const siangLegendW = 220;
  const siangLegendX = padX + gridW - 24 - siangLegendW;
  const pagiLegendX = siangLegendX - 14 - pagiLegendW;

  drawRoundedRect(ctx, pagiLegendX, legendY, pagiLegendW, pillH, 12);
  ctx.fillStyle = "#DBEAFE";
  ctx.fill();
  drawRoundedRect(ctx, pagiLegendX + 10, legendY + 9, 28, 26, 7);
  ctx.fillStyle = "#1D4ED8";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 15px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.fillText("P", pagiLegendX + 24, legendY + 23);
  ctx.fillStyle = "#0F172A";
  ctx.font = `800 15px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.fillText("PAGI (07–16 WIB)", pagiLegendX + 48, legendY + 23);

  // Siang legend
  drawRoundedRect(ctx, siangLegendX, legendY, siangLegendW, pillH, 12);
  ctx.fillStyle = "#FFEDD5";
  ctx.fill();
  drawRoundedRect(ctx, siangLegendX + 10, legendY + 9, 28, 26, 7);
  ctx.fillStyle = "#C2410C";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 15px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.fillText("S", siangLegendX + 24, legendY + 23);
  ctx.fillStyle = "#0F172A";
  ctx.font = `800 15px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.fillText("SIANG (17–21 WIB)", siangLegendX + 48, legendY + 23);

  // 2. Weekday Headers
  const weekdayY = padY + headerH + 18;
  WEEKDAY_HEADERS.forEach((dayName, colIdx) => {
    const cx = padX + colIdx * (cellW + colGap);
    const isWeekend = colIdx >= 5;
    drawRoundedRect(ctx, cx, weekdayY, cellW, weekdayBarH, 12);
    ctx.fillStyle = isWeekend ? "#B91C1C" : "#1E293B";
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 16px ${fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(dayName, cx + cellW / 2, weekdayY + weekdayBarH / 2 + 1);
  });

  // 3. Calendar Grid Cells
  const gridStartY = weekdayY + weekdayBarH + 12;

  weeks.forEach((week, wIdx) => {
    const cy = gridStartY + wIdx * (cellH + rowGap);

    week.forEach((day, colIdx) => {
      const cx = padX + colIdx * (cellW + colGap);

      if (!day) {
        drawRoundedRect(ctx, cx, cy, cellW, cellH, 14);
        ctx.fillStyle = "#F1F5F9";
        ctx.fill();
        ctx.strokeStyle = "#E2E8F0";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        return;
      }

      const pagiName = day.pagiPic?.trim().toUpperCase() || "";
      const siangName = day.siangPic?.trim().toUpperCase() || "";
      const isPagiHighlighted = Boolean(
        highlightUpper && pagiName === highlightUpper
      );
      const isSiangHighlighted = Boolean(
        highlightUpper && siangName === highlightUpper
      );
      const isDayHighlighted = isPagiHighlighted || isSiangHighlighted;
      const isDimmed = Boolean(highlightUpper && !isDayHighlighted);

      // Card background & border
      drawRoundedRect(ctx, cx, cy, cellW, cellH, 14);
      if (isDayHighlighted) {
        ctx.fillStyle = "#FEFCE8";
      } else if (day.isToday) {
        ctx.fillStyle = "#FFFBEB";
      } else if (day.isWeekend) {
        ctx.fillStyle = "#FFF5F5";
      } else {
        ctx.fillStyle = "#FFFFFF";
      }
      ctx.fill();

      ctx.lineWidth = isDayHighlighted || day.isToday ? 3 : 1.5;
      ctx.strokeStyle = isDayHighlighted
        ? "#0284C7"
        : day.isToday
          ? "#EAB308"
          : day.isWeekend
            ? "#FECACA"
            : "#CBD5E1";
      ctx.stroke();

      ctx.save();
      if (isDimmed) {
        ctx.globalAlpha = 0.32;
      }

      // Date number top-left
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = day.isWeekend ? "#DC2626" : "#0F172A";
      ctx.font = `900 24px ${fontFamily}`;
      ctx.fillText(String(day.dayNum), cx + 14, cy + 25);

      // Badge HARI INI or weekend tag top-right
      if (day.isToday) {
        drawRoundedRect(ctx, cx + cellW - 86, cy + 12, 74, 24, 8);
        ctx.fillStyle = "#FFD100";
        ctx.fill();
        ctx.fillStyle = "#0F172A";
        ctx.font = `800 11px ${fontFamily}`;
        ctx.textAlign = "center";
        ctx.fillText("HARI INI", cx + cellW - 49, cy + 24);
      } else if (isDayHighlighted) {
        drawRoundedRect(ctx, cx + cellW - 82, cy + 12, 70, 24, 8);
        ctx.fillStyle = "#0284C7";
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 11px ${fontFamily}`;
        ctx.textAlign = "center";
        ctx.fillText("JADWAL", cx + cellW - 47, cy + 24);
      }

      // Shift Pagi Pill
      const shiftX = cx + 12;
      const shiftW = cellW - 24;
      const shiftH = 40;
      const pagiY = cy + 48;

      drawRoundedRect(ctx, shiftX, pagiY, shiftW, shiftH, 10);
      ctx.fillStyle = isPagiHighlighted
        ? "#1D4ED8"
        : pagiName
          ? "#DBEAFE"
          : "#F1F5F9";
      ctx.fill();
      if (isPagiHighlighted) {
        ctx.strokeStyle = "#1E3A8A";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // P badge
      drawRoundedRect(ctx, shiftX + 7, pagiY + 7, 26, 26, 7);
      ctx.fillStyle = isPagiHighlighted
        ? "#FFFFFF"
        : pagiName
          ? "#1D4ED8"
          : "#94A3B8";
      ctx.fill();
      ctx.fillStyle = isPagiHighlighted ? "#1D4ED8" : "#FFFFFF";
      ctx.font = `900 14px ${fontFamily}`;
      ctx.textAlign = "center";
      ctx.fillText("P", shiftX + 20, pagiY + 21);

      ctx.textAlign = "left";
      ctx.fillStyle = isPagiHighlighted
        ? "#FFFFFF"
        : pagiName
          ? "#0F172A"
          : "#94A3B8";
      ctx.font = `800 17px ${fontFamily}`;
      ctx.fillText(
        pagiName || "—",
        shiftX + 42,
        pagiY + 21,
        shiftW - 50
      );

      // Shift Siang Pill
      const siangY = pagiY + shiftH + 8;
      drawRoundedRect(ctx, shiftX, siangY, shiftW, shiftH, 10);
      ctx.fillStyle = isSiangHighlighted
        ? "#C2410C"
        : siangName
          ? "#FFEDD5"
          : "#F1F5F9";
      ctx.fill();
      if (isSiangHighlighted) {
        ctx.strokeStyle = "#9A3412";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // S badge
      drawRoundedRect(ctx, shiftX + 7, siangY + 7, 26, 26, 7);
      ctx.fillStyle = isSiangHighlighted
        ? "#FFFFFF"
        : siangName
          ? "#C2410C"
          : "#94A3B8";
      ctx.fill();
      ctx.fillStyle = isSiangHighlighted ? "#C2410C" : "#FFFFFF";
      ctx.font = `900 14px ${fontFamily}`;
      ctx.textAlign = "center";
      ctx.fillText("S", shiftX + 20, siangY + 21);

      ctx.textAlign = "left";
      ctx.fillStyle = isSiangHighlighted
        ? "#FFFFFF"
        : siangName
          ? "#0F172A"
          : "#94A3B8";
      ctx.font = `800 17px ${fontFamily}`;
      ctx.fillText(
        siangName || "—",
        shiftX + 42,
        siangY + 21,
        shiftW - 50
      );

      ctx.restore();
    });
  });

  // 4. Summary Footer: Total Piket per PIC
  const footerY = gridStartY + gridH + 24;
  drawRoundedRect(ctx, padX, footerY, gridW, summarySectionH, 16);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#334155";
  ctx.font = `800 14px ${fontFamily}`;
  const footerTitle = highlightUpper
    ? `REKAP TOTAL PIKET BULAN INI  •  SOROTAN: ${highlightUpper}`
    : "REKAP TOTAL PIKET UPLOAD PER PIC BULAN INI";
  ctx.fillText(footerTitle, padX + 20, footerY + 24);

  if (picTotals.length > 0) {
    const chipGap = 12;
    const innerW = gridW - 40;
    const chipW = (innerW - chipGap * (chipsPerRow - 1)) / chipsPerRow;
    const chipH = 34;

    picTotals.forEach((item, idx) => {
      const r = Math.floor(idx / chipsPerRow);
      const c = idx % chipsPerRow;
      const x = padX + 20 + c * (chipW + chipGap);
      const y = footerY + 44 + r * (chipH + 10);
      const isHl = highlightUpper === item.nama;

      drawRoundedRect(ctx, x, y, chipW, chipH, 9);
      ctx.fillStyle = isHl ? "#0284C7" : "#F1F5F9";
      ctx.fill();

      ctx.textAlign = "left";
      ctx.fillStyle = isHl ? "#FFFFFF" : "#0F172A";
      ctx.font = `800 14px ${fontFamily}`;
      ctx.fillText(item.nama, x + 12, y + chipH / 2 + 1, chipW - 118);

      ctx.textAlign = "right";
      ctx.fillStyle = isHl ? "#E0F2FE" : "#334155";
      ctx.font = `700 13px ${fontFamily}`;
      ctx.fillText(
        `${item.pagi}P · ${item.siang}S (${item.total}x)`,
        x + chipW - 12,
        y + chipH / 2 + 1
      );
    });
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Gagal membuat file PNG jadwal."));
      },
      "image/png",
      1
    );
  });
}

export async function copyScheduleCalendarAsImage(
  input: ScheduleCalendarExportInput
): Promise<"copied" | "downloaded"> {
  const blob = await renderScheduleCalendarPngBlob(input);

  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof ClipboardItem !== "undefined"
  ) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      return "copied";
    } catch {
      // Fall back to direct PNG download if browser blocks ClipboardItem
    }
  }

  triggerPngDownload(blob, `Jadwal-Upload-SAPA-${input.month}.png`);
  return "downloaded";
}

export async function downloadScheduleCalendarAsImage(
  input: ScheduleCalendarExportInput
): Promise<void> {
  const blob = await renderScheduleCalendarPngBlob(input);
  triggerPngDownload(blob, `Jadwal-Upload-SAPA-${input.month}.png`);
}

function triggerPngDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
