import type { DailyShiftAuditRow } from "@/types/database";

export interface ScheduleMatrixMemberRow {
  nama: string;
  kategori: string;
  regionLabel: string;
  isActive: boolean;
  activeFrom: string | null;
  inactiveFrom: string | null;
}

export interface ScheduleMatrixExportInput {
  month: string;
  dailyRows: DailyShiftAuditRow[];
  members: ScheduleMatrixMemberRow[];
}

export type ScheduleCellCode = "P7" | "S13" | "L" | "-";

export function getScheduleCellCode(
  member: ScheduleMatrixMemberRow,
  day: DailyShiftAuditRow
): ScheduleCellCode {
  const upper = member.nama.trim().toUpperCase();
  if (day.pagiPic?.trim().toUpperCase() === upper) return "P7";
  if (day.siangPic?.trim().toUpperCase() === upper) return "S13";
  if (member.activeFrom && day.tanggal < member.activeFrom) return "-";
  if (member.inactiveFrom && day.tanggal >= member.inactiveFrom) return "-";
  if (!member.isActive && !member.inactiveFrom) return "-";
  return "L";
}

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

function shortDayIndo2(dayShort: string): string {
  switch (dayShort.trim().toUpperCase()) {
    case "SEN":
      return "SN";
    case "SEL":
      return "SL";
    case "RAB":
      return "RB";
    case "KAM":
      return "KM";
    case "JUM":
      return "JM";
    case "SAB":
      return "SB";
    case "MIN":
      return "MG";
    default:
      return dayShort.slice(0, 2).toUpperCase();
  }
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: string,
  text: string,
  fg: string,
  font: string,
  borderColor = "#94A3B8",
  align: "center" | "left" = "center"
) {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  if (!text) return;
  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.textBaseline = "middle";
  if (align === "left") {
    ctx.textAlign = "left";
    ctx.fillText(text, x + 8, y + h / 2, w - 14);
  } else {
    ctx.textAlign = "center";
    ctx.fillText(text, x + w / 2, y + h / 2, w - 4);
  }
}

export async function renderScheduleMatrixPngBlob(
  input: ScheduleMatrixExportInput
): Promise<Blob> {
  const { month, dailyRows, members } = input;
  const dayCount = dailyRows.length;

  const pad = 16;
  const regW = 68;
  const nameW = 132;
  const leftSummaryW = regW + nameW; // 200px (juga dipakai label baris ringkasan bawah)
  const dayW = 34;
  const totW = 66;
  const rowH = 26;
  const headerTopH = 26;
  const headerDayH = 22;
  const headerDowH = 22;
  const footerH = 26;

  const totalDaysW = dayCount * dayW;
  const rightTotalsW = totW * 4;
  const tableW = leftSummaryW + totalDaysW + rightTotalsW;
  const summaryRowsCount = 4; // Pagi, Siang, Masuk, Libur
  const bodyRowsCount = Math.max(members.length, 1);
  const tableH =
    headerTopH +
    headerDayH +
    headerDowH +
    bodyRowsCount * rowH +
    summaryRowsCount * rowH;

  const width = tableW + pad * 2;
  const height = tableH + pad * 2 + footerH;
  const scale = 2;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D tidak didukung browser ini.");
  }

  ctx.scale(scale, scale);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  const fontBold = '700 11px "Segoe UI", system-ui, -apple-system, sans-serif';
  const fontHeavy = '800 11px "Segoe UI", system-ui, -apple-system, sans-serif';
  const fontSmallBold =
    '700 10px "Segoe UI", system-ui, -apple-system, sans-serif';
  const fontTitle = '800 13px "Segoe UI", system-ui, -apple-system, sans-serif';

  const startX = pad;
  const startY = pad;

  // Row 0: Judul Pojok Kiri + Banner Bulan + Header Total Kanan
  drawCell(
    ctx,
    startX,
    startY,
    leftSummaryW,
    headerTopH,
    "#FFFDF5",
    "JADWAL PIKET UPLOAD SAPA",
    "#18181B",
    fontBold,
    "#334155"
  );
  drawCell(
    ctx,
    startX + leftSummaryW,
    startY,
    totalDaysW,
    headerTopH,
    "#B91C1C",
    formatMonthTitleIndo(month).toUpperCase(),
    "#FFFFFF",
    fontTitle,
    "#7F1D1D"
  );

  // Header Total Kanan (span 3 baris header = 70px)
  const rightStartX = startX + leftSummaryW + totalDaysW;
  const rightHeaders = [
    { label: "Total Pagi (P7)", bg: "#DBEAFE", fg: "#1E3A8A" },
    { label: "Total Siang (S13)", bg: "#FFEDD5", fg: "#9A3412" },
    { label: "Total Libur (L)", bg: "#4D7C0F", fg: "#FFFFFF" },
    { label: "Total Masuk", bg: "#6D28D9", fg: "#FFFFFF" },
  ];
  const fullHeaderH = headerTopH + headerDayH + headerDowH;
  rightHeaders.forEach((rh, idx) => {
    const rx = rightStartX + idx * totW;
    ctx.fillStyle = rh.bg;
    ctx.fillRect(rx, startY, totW, fullHeaderH);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.strokeRect(rx + 0.5, startY + 0.5, totW - 1, fullHeaderH - 1);

    ctx.fillStyle = rh.fg;
    ctx.font = fontSmallBold;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const words = rh.label.split(" ");
    if (words.length >= 3) {
      const line1 = words.slice(0, 2).join(" ");
      const line2 = words.slice(2).join(" ");
      ctx.fillText(line1, rx + totW / 2, startY + fullHeaderH / 2 - 8, totW - 6);
      ctx.fillText(line2, rx + totW / 2, startY + fullHeaderH / 2 + 8, totW - 6);
    } else {
      ctx.fillText(rh.label, rx + totW / 2, startY + fullHeaderH / 2, totW - 6);
    }
  });

  // Row 1 & Row 2 Left: Regional & Nama PIC
  const row1Y = startY + headerTopH;
  const row2Y = row1Y + headerDayH;
  drawCell(
    ctx,
    startX,
    row1Y,
    regW,
    headerDayH + headerDowH,
    "#B91C1C",
    "Regional",
    "#FFFFFF",
    fontBold,
    "#7F1D1D"
  );
  drawCell(
    ctx,
    startX + regW,
    row1Y,
    nameW,
    headerDayH + headerDowH,
    "#B91C1C",
    "Nama PIC",
    "#FFFFFF",
    fontBold,
    "#7F1D1D"
  );

  // Day Headers (1..N + Hari)
  dailyRows.forEach((day, dIdx) => {
    const dx = startX + leftSummaryW + dIdx * dayW;
    drawCell(
      ctx,
      dx,
      row1Y,
      dayW,
      headerDayH,
      day.isToday ? "#FFD100" : "#B91C1C",
      String(day.dayNum),
      day.isToday ? "#18181B" : "#FFFFFF",
      fontHeavy,
      "#7F1D1D"
    );
    drawCell(
      ctx,
      dx,
      row2Y,
      dayW,
      headerDowH,
      day.isWeekend ? "#DC2626" : "#09090B",
      shortDayIndo2(day.dayShort),
      "#FFFFFF",
      fontSmallBold,
      "#334155"
    );
  });

  // Member Rows
  const bodyStartY = startY + fullHeaderH;
  const pagiCounts = new Array<number>(dayCount).fill(0);
  const siangCounts = new Array<number>(dayCount).fill(0);
  const liburCounts = new Array<number>(dayCount).fill(0);

  if (members.length === 0) {
    drawCell(
      ctx,
      startX,
      bodyStartY,
      tableW,
      rowH,
      "#FAFAFA",
      "Belum ada peserta piket pada bulan ini.",
      "#71717A",
      fontBold
    );
  } else {
    members.forEach((m, rIdx) => {
      const ry = bodyStartY + rIdx * rowH;
      drawCell(
        ctx,
        startX,
        ry,
        regW,
        rowH,
        "#FFFFFF",
        m.regionLabel || m.kategori,
        "#18181B",
        fontSmallBold,
        "#CBD5E1"
      );
      drawCell(
        ctx,
        startX + regW,
        ry,
        nameW,
        rowH,
        "#FFFFFF",
        m.nama,
        "#09090B",
        fontBold,
        "#CBD5E1",
        "left"
      );

      let cntPagi = 0;
      let cntSiang = 0;
      let cntLibur = 0;

      dailyRows.forEach((day, dIdx) => {
        const dx = startX + leftSummaryW + dIdx * dayW;
        const code = getScheduleCellCode(m, day);
        let bg = "#F4F4F5";
        let fg = "#A1A1AA";

        if (code === "P7") {
          bg = "#DBEAFE";
          fg = "#1E3A8A";
          cntPagi += 1;
          pagiCounts[dIdx] += 1;
        } else if (code === "S13") {
          bg = "#FFEDD5";
          fg = "#9A3412";
          cntSiang += 1;
          siangCounts[dIdx] += 1;
        } else if (code === "L") {
          bg = "#558B2F";
          fg = "#FFFFFF";
          cntLibur += 1;
          liburCounts[dIdx] += 1;
        }

        drawCell(ctx, dx, ry, dayW, rowH, bg, code, fg, fontHeavy, "#CBD5E1");
      });

      const masuk = cntPagi + cntSiang;
      const totals = [cntPagi, cntSiang, cntLibur, masuk];
      totals.forEach((val, tIdx) => {
        drawCell(
          ctx,
          rightStartX + tIdx * totW,
          ry,
          totW,
          rowH,
          tIdx === 3 ? "#F5F3FF" : "#FFFFFF",
          String(val),
          tIdx === 3 ? "#5B21B6" : "#0F172A",
          fontHeavy,
          "#CBD5E1"
        );
      });
    });
  }

  // Bottom Summary Rows
  const sumStartY = bodyStartY + bodyRowsCount * rowH;
  const summaryRows = [
    {
      label: "Jumlah Shift Pagi (P7)",
      values: pagiCounts,
      rowBg: "#EFF6FF",
      zeroBg: "#FECACA",
      zeroFg: "#991B1B",
    },
    {
      label: "Jumlah Shift Siang (S13)",
      values: siangCounts,
      rowBg: "#FFF7ED",
      zeroBg: "#FECACA",
      zeroFg: "#991B1B",
    },
    {
      label: "Jumlah Personel Masuk",
      values: pagiCounts.map((p, i) => p + siangCounts[i]),
      rowBg: "#F8FAFC",
      zeroBg: "#FECACA",
      zeroFg: "#991B1B",
    },
    {
      label: "Jumlah Libur (L)",
      values: liburCounts,
      rowBg: "#F1F5F9",
      zeroBg: "#F1F5F9",
      zeroFg: "#334155",
    },
  ];

  summaryRows.forEach((sr, sIdx) => {
    const sy = sumStartY + sIdx * rowH;
    drawCell(
      ctx,
      startX,
      sy,
      leftSummaryW,
      rowH,
      "#E2E8F0",
      sr.label,
      "#0F172A",
      fontSmallBold,
      "#94A3B8"
    );
    sr.values.forEach((v, dIdx) => {
      const dx = startX + leftSummaryW + dIdx * dayW;
      const isZero = v === 0;
      drawCell(
        ctx,
        dx,
        sy,
        dayW,
        rowH,
        isZero ? sr.zeroBg : sr.rowBg,
        String(v),
        isZero ? sr.zeroFg : "#0F172A",
        fontBold,
        "#CBD5E1"
      );
    });
    const sumTotal = sr.values.reduce((acc, v) => acc + v, 0);
    drawCell(
      ctx,
      rightStartX,
      sy,
      rightTotalsW,
      rowH,
      sIdx === 2 ? "#EDE9FE" : "#F8FAFC",
      sIdx === 3 ? `Total: ${sumTotal}` : `${sumTotal} shift`,
      "#334155",
      fontSmallBold,
      "#CBD5E1"
    );
  });

  // Footer legend
  const footerY = sumStartY + summaryRowsCount * rowH + 6;
  ctx.fillStyle = "#475569";
  ctx.font = fontSmallBold;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "Keterangan: P7 = Shift Pagi (07:00–16:00 WIB)  |  S13 = Shift Siang (17:00–21:00 WIB)  |  L = Libur Shift Upload  |  HO SAPA Monitoring",
    startX,
    footerY + 10
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Gagal merender gambar jadwal."));
      },
      "image/png",
      1
    );
  });
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyScheduleMatrixAsImage(
  input: ScheduleMatrixExportInput
): Promise<"copied" | "downloaded"> {
  const blob = await renderScheduleMatrixPngBlob(input);
  const canCopyImage =
    typeof navigator !== "undefined" &&
    Boolean(navigator.clipboard?.write) &&
    typeof ClipboardItem !== "undefined";

  if (canCopyImage) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      return "copied";
    } catch {
      // Fallback otomatis ke download PNG jika clipboard diblokir browser
    }
  }

  triggerBlobDownload(blob, `Jadwal-Piket-Upload-SAPA-${input.month}.png`);
  return "downloaded";
}

export async function downloadScheduleMatrixAsImage(
  input: ScheduleMatrixExportInput
): Promise<void> {
  const blob = await renderScheduleMatrixPngBlob(input);
  triggerBlobDownload(blob, `Jadwal-Piket-Upload-SAPA-${input.month}.png`);
}
