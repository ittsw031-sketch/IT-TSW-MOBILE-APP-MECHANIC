import { isValidDateString } from "./datetime";
import type {
  RecapFilterState,
  RecapQueryParams,
} from "@/types/recap";

/** Susun query string sesuai kontrak filter backend. */
export function recapSearchParams(params: RecapQueryParams): string {
  const search = new URLSearchParams();
  search.set("period", params.period);

  if (params.period === "employee") {
    if (params.userId) {
      search.set("userId", String(params.userId));
    }

    if (params.from) {
      search.set("from", params.from);
    }

    if (params.to) {
      search.set("to", params.to);
    }
  } else if (params.date) {
    search.set("date", params.date);
  }

  if (params.period !== "employee") {
    if (params.userId) {
      search.set("userId", String(params.userId));
    }

    if (params.divisionId) {
      search.set("divisionId", String(params.divisionId));
    }

    if (params.machineId) {
      search.set("machineId", String(params.machineId));
    }
  }

  return search.toString();
}

/** Ubah state filter layar menjadi query backend. */
export function toRecapQuery(filters: RecapFilterState): RecapQueryParams {
  if (filters.period === "employee") {
    return {
      period: "employee",
      userId: filters.userId,
      from: filters.from,
      to: filters.to,
    };
  }

  return {
    period: filters.period,
    date: filters.date,
    userId: filters.userId,
    divisionId: filters.divisionId,
    machineId: filters.machineId,
  };
}

/** True bila filter cukup lengkap dan tanggalnya valid untuk dipanggil. */
export function isRecapQueryReady(filters: RecapFilterState): boolean {
  if (filters.period === "employee") {
    return (
      typeof filters.userId === "number" &&
      filters.userId > 0 &&
      isValidDateString(filters.from) &&
      isValidDateString(filters.to) &&
      filters.from <= filters.to
    );
  }

  return isValidDateString(filters.date);
}

/** Ringkasan filter aktif untuk ditampilkan di kartu periode. */
export function recapFilterSummary(input: {
  employeeName?: string | null;
  divisionName?: string | null;
  machineName?: string | null;
}): string {
  const parts: string[] = [];

  if (input.employeeName) {
    parts.push(`Karyawan: ${input.employeeName}`);
  }

  if (input.divisionName) {
    parts.push(`Divisi: ${input.divisionName}`);
  }

  if (input.machineName) {
    parts.push(`Mesin: ${input.machineName}`);
  }

  return parts.length > 0 ? parts.join(" • ") : "Semua data";
}
