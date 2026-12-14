import { eq } from "drizzle-orm";
import { db } from "@/db";
import { divisions, machines, users, workReports } from "@/db/schema";
import { env } from "./env";
import { ApiError } from "./http";
import type { PhotoInputSource } from "./storage";

export type ReportStatus = "draft" | "in_progress" | "selesai";
export type PhotoSource = "camera" | "gallery" | "mixed";
export type ScanSource = "scan" | "admin_override" | "legacy";

type MachineStatus = "normal" | "rusak" | "maintenance";

type ReportRow = {
  id: number;
  userId: number;
  nomorKaryawan: string;
  divisionId: number | null;
  divisionNama: string | null;
  machineId: number;
  machineKode: string | null;
  machineNama: string | null;
  machineMerkTipe: string | null;
  machineStatus: MachineStatus | null;
  namaPelapor: string;
  kerusakan: string;
  keteranganTambahan: string | null;
  startTime: Date | null;
  finishTime: Date | null;
  durationSeconds: number | null;
  photoBeforeUrl: string | null;
  photoAfterUrl: string | null;
  photoSource: PhotoSource;
  latitude: string | null;
  longitude: string | null;
  status: ReportStatus;
  scanSource: ScanSource;
  createdAt: Date | null;
  userNama: string | null;
  userNomorKaryawan: string | null;
};

export type ReportResponse = {
  id: number;
  userId: number;
  nomorKaryawan: string;
  user: {
    id: number;
    nomorKaryawan: string | null;
    nama: string | null;
  };
  divisionId: number | null;
  division: { id: number; namaDivisi: string } | null;
  machineId: number;
  machine: {
    id: number;
    kodeMesin: string | null;
    namaMesin: string | null;
    merkTipe: string | null;
    status: MachineStatus | null;
  } | null;
  namaPelapor: string;
  kerusakan: string;
  keteranganTambahan: string | null;
  startTime: Date | null;
  finishTime: Date | null;
  durationSeconds: number | null;
  photoBeforeUrl: string | null;
  photoAfterUrl: string | null;
  photoSource: PhotoSource;
  latitude: string | null;
  longitude: string | null;
  status: ReportStatus;
  scanSource: ScanSource;
  createdAt: Date | null;
};

export const reportSelection = {
  id: workReports.id,
  userId: workReports.userId,
  nomorKaryawan: workReports.nomorKaryawan,
  divisionId: workReports.divisionId,
  divisionNama: divisions.namaDivisi,
  machineId: workReports.machineId,
  machineKode: machines.kodeMesin,
  machineNama: machines.namaMesin,
  machineMerkTipe: machines.merkTipe,
  machineStatus: machines.status,
  namaPelapor: workReports.namaPelapor,
  kerusakan: workReports.kerusakan,
  keteranganTambahan: workReports.keteranganTambahan,
  startTime: workReports.startTime,
  finishTime: workReports.finishTime,
  durationSeconds: workReports.durationSeconds,
  photoBeforeUrl: workReports.photoBeforeUrl,
  photoAfterUrl: workReports.photoAfterUrl,
  photoSource: workReports.photoSource,
  latitude: workReports.latitude,
  longitude: workReports.longitude,
  status: workReports.status,
  scanSource: workReports.scanSource,
  createdAt: workReports.createdAt,
  userNama: users.nama,
  userNomorKaryawan: users.nomorKaryawan,
} as const;

export function resolvePublicFileUrl(
  value: string | null,
  request: Request,
): string | null {
  if (!value) {
    return null;
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  // `request.url` pada `next start` dapat berisi host internal (localhost).
  // Header Host dari client lebih tepat untuk dev di LAN, sedangkan produksi
  // tetap disarankan mengisi FILE_BASE_URL.
  const requestUrl = new URL(request.url);
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol = forwardedProto || requestUrl.protocol.replace(":", "");
  const host = request.headers.get("host") || requestUrl.host;

  const base = (env.FILE_BASE_URL || `${protocol}://${host}`).replace(
    /\/+$/,
    "",
  );

  return `${base}${value.startsWith("/") ? "" : "/"}${value}`;
}

export function toReportResponse(
  row: ReportRow,
  request: Request,
): ReportResponse {
  return {
    id: row.id,
    userId: row.userId,
    nomorKaryawan: row.nomorKaryawan,
    user: {
      id: row.userId,
      nomorKaryawan: row.userNomorKaryawan,
      nama: row.userNama,
    },
    divisionId: row.divisionId,
    division:
      row.divisionId !== null && row.divisionNama !== null
        ? { id: row.divisionId, namaDivisi: row.divisionNama }
        : null,
    machineId: row.machineId,
    machine:
      row.machineKode !== null && row.machineNama !== null
        ? {
            id: row.machineId,
            kodeMesin: row.machineKode,
            namaMesin: row.machineNama,
            merkTipe: row.machineMerkTipe,
            status: row.machineStatus,
          }
        : null,
    namaPelapor: row.namaPelapor,
    kerusakan: row.kerusakan,
    keteranganTambahan: row.keteranganTambahan,
    startTime: row.startTime,
    finishTime: row.finishTime,
    durationSeconds: row.durationSeconds,
    photoBeforeUrl: resolvePublicFileUrl(row.photoBeforeUrl, request),
    photoAfterUrl: resolvePublicFileUrl(row.photoAfterUrl, request),
    photoSource: row.photoSource,
    latitude: row.latitude,
    longitude: row.longitude,
    status: row.status,
    scanSource: row.scanSource,
    createdAt: row.createdAt,
  };
}

export async function findReportById(
  id: number,
  request: Request,
): Promise<ReportResponse | null> {
  const [row] = await db
    .select(reportSelection)
    .from(workReports)
    .leftJoin(divisions, eq(workReports.divisionId, divisions.id))
    .leftJoin(machines, eq(workReports.machineId, machines.id))
    .leftJoin(users, eq(workReports.userId, users.id))
    .where(eq(workReports.id, id))
    .limit(1);

  return row ? toReportResponse(row, request) : null;
}

export async function findReportRecordById(id: number) {
  const [row] = await db
    .select()
    .from(workReports)
    .where(eq(workReports.id, id))
    .limit(1);

  return row ?? null;
}

/**
 * Durasi selalu dihitung di server dari pasangan waktu yang tersimpan, bukan
 * dari nilai kiriman client, agar konsisten dengan timer `Start`/`Finish`.
 */
export function computeDurationSeconds(
  startTime: Date,
  finishTime: Date,
): number {
  const seconds = Math.round(
    (finishTime.getTime() - startTime.getTime()) / 1000,
  );

  if (seconds < 0) {
    throw new ApiError(
      400,
      "INVALID_TIME_RANGE",
      "Waktu selesai tidak boleh lebih awal daripada waktu mulai.",
    );
  }

  return seconds;
}

/**
 * Menggabungkan sumber dua foto menjadi nilai enum `photo_source`.
 * Bila hanya satu foto yang ada (mis. laporan in_progress), sumber foto itu
 * yang dipakai.
 */
export function computePhotoSource(
  before: PhotoInputSource | null,
  after: PhotoInputSource | null,
): PhotoSource | null {
  if (!before && !after) {
    return null;
  }

  if (before && after) {
    return before === after ? before : "mixed";
  }

  return before ?? after;
}

/**
 * Nama file menyimpan sumber foto (`-camera` / `-gallery`) agar saat satu foto
 * diganti, sumber foto pasangannya tetap bisa diketahui tanpa kolom tambahan.
 */
export function parsePhotoSourceFromPublicPath(
  value: string | null,
): PhotoInputSource | null {
  if (!value) {
    return null;
  }

  let pathname = value;

  if (/^https?:\/\//i.test(value)) {
    try {
      pathname = new URL(value).pathname;
    } catch {
      return null;
    }
  }

  const cleanPath = pathname.split("?")[0].split("#")[0];
  const match = /-(camera|gallery)\.[a-z0-9]+$/i.exec(cleanPath);

  if (!match) {
    return null;
  }

  return match[1].toLowerCase() as PhotoInputSource;
}

export function getEffectivePhotoSource(
  value: string | null,
  fallback: PhotoSource,
): PhotoInputSource | null {
  if (!value) {
    return null;
  }

  return (
    parsePhotoSourceFromPublicPath(value) ??
    (fallback === "gallery" ? "gallery" : "camera")
  );
}
