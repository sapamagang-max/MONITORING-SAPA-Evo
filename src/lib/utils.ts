import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getTodayDateWIB(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

export function getCurrentHourWIB(): string {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    hour12: false,
  }).format(new Date());
  return `${hour.padStart(2, "0")}.00`;
}

export function shiftDateWIB(dateStr: string, deltaDays: number): string {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  const utcMs = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]) + deltaDays,
    12,
    0,
    0
  );
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatTanggalIndo(dateStr: string): string {
  if (!dateStr) return "-";
  const date = new Date(`${dateStr}T00:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

/**
 * Mengubah format jam tersimpan (misal "08.00" atau "8.00") menjadi tampilan "08:00".
 */
export function formatJamColon(jam: string | null | undefined): string {
  const trimmed = jam?.trim();
  if (!trimmed) return "-";
  const normalized = trimmed.replace(/\./g, ":");
  const match = normalized.match(/^(\d{1,2}):(\d{1,2})$/);
  if (match) {
    return `${match[1].padStart(2, "0")}:${match[2].padStart(2, "0")}`;
  }
  return normalized;
}

/**
 * Mengubah jam ke format sortable 24-jam "HH:MM" untuk membandingkan urutan kronologis.
 */
export function normalizeJamSortKey(jam: string | null | undefined): string {
  return formatJamColon(jam);
}

/**
 * Menampilkan rentang jam singkat & cepat dibaca:
 * - Muncul di 1 jam: "08:00"
 * - Muncul dari 08:00 s/d 21:00: "08:00 - 21:00"
 */
export function formatJamRange(
  firstJam?: string | null,
  lastJam?: string | null,
  fallbackJam?: string | null
): string {
  const first = firstJam ? formatJamColon(firstJam) : null;
  const last = lastJam ? formatJamColon(lastJam) : null;
  if (first && last) {
    return first === last ? first : `${first} - ${last}`;
  }
  return formatJamColon(last ?? first ?? fallbackJam);
}
