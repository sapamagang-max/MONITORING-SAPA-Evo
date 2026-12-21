export const DAY_SLA_FILTER_LABEL = "⚠️ Day SLA (≥ 1 Hari)";

/**
 * Mengurai tanggal order dari nomor shipment standar seperti `S-261215-AGGTSXF`
 * (`26` = 2026, `12` = bulan 12, `15` = tanggal 15) -> `"2026-12-15"`.
 */
export function parseOrderDateFromShipment(
  shipment: string | null | undefined
): string | null {
  const raw = (shipment ?? "").trim();
  const match = raw.match(/^[^-]+-(\d{2})(\d{2})(\d{2})(?:-|$)/);
  if (!match) return null;
  const year = 2000 + Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseIsoDateUtcMs(raw: string | null | undefined): number | null {
  const s = (raw ?? "").trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const ms = Date.UTC(y, mo - 1, d);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Menghitung selisih hari (`Day SLA`) antara tanggal tarikan tiket dan tanggal order dari shipment.
 * Mengembalikan angka `>= 1` jika berbeda tanggal (walau order kemarin malam & ditarik pagi ini),
 * atau `null` jika tanggal sama (`0 Hari`).
 */
export function computeDaySla(
  tanggal: string | null | undefined,
  shipment: string | null | undefined,
  shipDate?: string | null
): number | null {
  const refMs = parseIsoDateUtcMs(tanggal);
  if (refMs === null) return null;
  const orderDate =
    parseOrderDateFromShipment(shipment) ??
    (shipDate ? shipDate.trim().slice(0, 10) : null);
  const ordMs = parseIsoDateUtcMs(orderDate);
  if (ordMs === null) return null;
  const diffDays = Math.round((refMs - ordMs) / 86_400_000);
  return diffDays >= 1 ? diffDays : null;
}

export function formatDaySlaLabel(days: number): string {
  return `⚠️ ${days} Hari`;
}

export function isDaySlaLabel(label: string | null | undefined): boolean {
  const s = (label ?? "").trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  return (
    s.startsWith("⚠️") ||
    lower === "day_sla" ||
    lower.includes("hari")
  );
}

export function getEffectiveSlaDisplay(item: {
  sla?: string | null;
  day_sla?: number | null;
  tanggal?: string | null;
  shipment?: string | null;
  ship_date?: string | null;
}): {
  isDaySla: boolean;
  days: number | null;
  label: string;
  tooltip: string;
} {
  const resolvedDays =
    typeof item.day_sla === "number" && item.day_sla >= 1
      ? item.day_sla
      : computeDaySla(item.tanggal, item.shipment, item.ship_date);

  if (resolvedDays !== null && resolvedDays >= 1) {
    const orderDate = parseOrderDateFromShipment(item.shipment);
    const label = formatDaySlaLabel(resolvedDays);
    const parts = [
      orderDate ? `Order tgl ${orderDate}` : null,
      `Mengendap ${resolvedDays} Hari`,
      item.sla ? `SLA Pusat: ${item.sla}` : null,
    ].filter(Boolean);
    return {
      isDaySla: true,
      days: resolvedDays,
      label,
      tooltip: parts.join(" • "),
    };
  }

  const rawSla = item.sla?.trim() || "";
  if (isDaySlaLabel(rawSla)) {
    return {
      isDaySla: true,
      days: null,
      label: rawSla,
      tooltip: rawSla,
    };
  }

  return {
    isDaySla: false,
    days: null,
    label: rawSla || "-",
    tooltip: rawSla,
  };
}
