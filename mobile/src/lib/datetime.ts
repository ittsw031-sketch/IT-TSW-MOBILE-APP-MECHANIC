/**
 * Formatter tanggal & durasi dengan zona waktu Asia/Jakarta (WIB, UTC+7).
 *
 * Perhitungan dilakukan manual dari komponen UTC setelah menggeser 7 jam,
 * sehingga tidak bergantung pada dukungan timezone `Intl` di Hermes maupun
 * timezone perangkat pengguna.
 */

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const DAY_NAMES = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

function parseInstant(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toWib(value: Date): Date {
  return new Date(value.getTime() + WIB_OFFSET_MS);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatWibDateLong(value: Date | string | null | undefined): string {
  const instant = parseInstant(value);

  if (!instant) {
    return "-";
  }

  const wib = toWib(instant);
  return `${DAY_NAMES[wib.getUTCDay()]}, ${wib.getUTCDate()} ${
    MONTH_NAMES[wib.getUTCMonth()]
  } ${wib.getUTCFullYear()}`;
}

export function formatWibDateShort(value: Date | string | null | undefined): string {
  const instant = parseInstant(value);

  if (!instant) {
    return "-";
  }

  const wib = toWib(instant);
  return `${wib.getUTCDate()} ${
    MONTH_NAMES_SHORT[wib.getUTCMonth()]
  } ${wib.getUTCFullYear()}`;
}

export function formatWibTime(value: Date | string | null | undefined): string {
  const instant = parseInstant(value);

  if (!instant) {
    return "-";
  }

  const wib = toWib(instant);
  return `${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}:${pad(
    wib.getUTCSeconds(),
  )}`;
}

/** Contoh: `11 Des 2026, 14:05:09`. */
export function formatWibDateTime(
  value: Date | string | null | undefined,
): string {
  const instant = parseInstant(value);

  if (!instant) {
    return "-";
  }

  return `${formatWibDateShort(instant)}, ${formatWibTime(instant)}`;
}

/** Timer `HH:MM:SS`. Nilai jam bisa lebih dari 99 untuk pekerjaan sangat lama. */
export function formatDurationClock(totalSeconds: number | null): string {
  const safe = Math.max(0, Math.floor(totalSeconds ?? 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  return `${String(hours).padStart(2, "0")}:${pad(minutes)}:${pad(seconds)}`;
}

/** Contoh: `1 jam 2 menit 3 detik`. */
export function formatDurationText(totalSeconds: number | null): string {
  if (totalSeconds === null || totalSeconds === undefined) {
    return "-";
  }

  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  return `${hours} jam ${minutes} menit ${seconds} detik`;
}

/** Selisih detik antara dua waktu, minimal 0. */
export function secondsBetween(start: Date, end: Date): number {
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
}

type DateParts = { year: number; month: number; day: number };

function parseDateString(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

function formatDateParts(parts: DateParts): string {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function isValidDateString(value: string): boolean {
  return parseDateString(value) !== null;
}

/** Tanggal kalender hari ini menurut WIB, format `YYYY-MM-DD`. */
export function todayWibDateString(now = new Date()): string {
  const wib = toWib(now);
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(
    wib.getUTCDate(),
  )}`;
}

/** Geser tanggal kalender (`YYYY-MM-DD`) sejumlah hari. */
export function addDaysToDateString(value: string, amount: number): string {
  const parts = parseDateString(value);

  if (!parts) {
    return value;
  }

  const date = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + amount),
  );

  return formatDateParts({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

/** Contoh: `Jumat, 11 Desember 2026`. */
export function formatDateOnlyLong(value: string): string {
  const parts = parseDateString(value);

  if (!parts) {
    return "-";
  }

  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return `${DAY_NAMES[date.getUTCDay()]}, ${parts.day} ${
    MONTH_NAMES[parts.month - 1]
  } ${parts.year}`;
}

export function isDateRangeValid(from: string, to: string): boolean {
  return (
    isValidDateString(from) && isValidDateString(to) && from <= to
  );
}

