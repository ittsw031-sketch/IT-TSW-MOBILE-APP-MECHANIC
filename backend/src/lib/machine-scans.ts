import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  divisions,
  machineScans,
  machines,
  users,
  workReports,
} from "@/db/schema";
import { ApiError } from "./http";
import { resolvePublicFileUrl, reportSelection, toReportResponse } from "./reports";

/** Masa berlaku sesi scan: 30 menit dan sekali pakai. */
export const SCAN_TTL_MS = 30 * 60 * 1000;

export type ScanRow = typeof machineScans.$inferSelect;

export type ScanSessionResponse = {
  id: number;
  userId: number;
  machineId: number;
  scannedCode: string;
  scannedAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  cancelledAt: Date | null;
  isExpired: boolean;
  isUsable: boolean;
};

export function toScanSessionResponse(row: ScanRow): ScanSessionResponse {
  const now = Date.now();
  const expired = row.expiresAt.getTime() <= now;

  return {
    id: row.id,
    userId: row.userId,
    machineId: row.machineId,
    scannedCode: row.scannedCode,
    scannedAt: row.scannedAt,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    cancelledAt: row.cancelledAt,
    isExpired: expired,
    isUsable: !expired && !row.usedAt && !row.cancelledAt,
  };
}

export async function findScanById(id: number): Promise<ScanRow | null> {
  const [row] = await db
    .select()
    .from(machineScans)
    .where(eq(machineScans.id, id))
    .limit(1);

  return row ?? null;
}

export async function createMachineScan(params: {
  userId: number;
  machineId: number;
  scannedCode: string;
}): Promise<ScanRow> {
  const scannedAt = new Date();
  const expiresAt = new Date(scannedAt.getTime() + SCAN_TTL_MS);

  const [inserted] = await db
    .insert(machineScans)
    .values({
      userId: params.userId,
      machineId: params.machineId,
      scannedCode: params.scannedCode,
      scannedAt,
      expiresAt,
    })
    .$returningId();

  const row = await findScanById(inserted.id);

  if (!row) {
    throw new ApiError(
      500,
      "SCAN_CREATE_FAILED",
      "Sesi scan gagal dibuat. Coba lagi.",
    );
  }

  return row;
}

/**
 * Memvalidasi sesi scan yang dipakai saat mengirim laporan. Semua aturan
 * ditegakkan di server sehingga UI tidak bisa diakali.
 */
export async function requireUsableScan(
  scanId: number,
  userId: number,
): Promise<ScanRow> {
  const row = await findScanById(scanId);

  if (!row) {
    throw new ApiError(
      404,
      "SCAN_NOT_FOUND",
      "Sesi scan tidak ditemukan. Silakan pindai ulang QR mesin.",
    );
  }

  if (row.userId !== userId) {
    throw new ApiError(
      403,
      "SCAN_FORBIDDEN",
      "Sesi scan ini bukan milik akun Anda.",
    );
  }

  if (row.cancelledAt) {
    throw new ApiError(
      409,
      "SCAN_CANCELLED",
      "Sesi scan sudah dibatalkan. Silakan pindai ulang QR mesin.",
    );
  }

  if (row.usedAt) {
    throw new ApiError(
      409,
      "SCAN_USED",
      "Sesi scan sudah dipakai untuk laporan lain. Silakan pindai ulang QR mesin.",
    );
  }

  if (row.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(
      410,
      "SCAN_EXPIRED",
      "Sesi scan sudah kedaluwarsa (30 menit). Silakan pindai ulang QR mesin.",
    );
  }

  return row;
}

export async function markScanUsed(scanId: number): Promise<void> {
  await db
    .update(machineScans)
    .set({ usedAt: new Date() })
    .where(and(eq(machineScans.id, scanId), isNull(machineScans.usedAt)));
}

export async function cancelScan(
  scanId: number,
  userId: number,
  isAdmin: boolean,
): Promise<void> {
  const row = await findScanById(scanId);

  if (!row) {
    throw new ApiError(404, "SCAN_NOT_FOUND", "Sesi scan tidak ditemukan.");
  }

  if (!isAdmin && row.userId !== userId) {
    throw new ApiError(
      403,
      "SCAN_FORBIDDEN",
      "Sesi scan ini bukan milik akun Anda.",
    );
  }

  if (row.cancelledAt || row.usedAt) {
    return;
  }

  await db
    .update(machineScans)
    .set({ cancelledAt: new Date() })
    .where(eq(machineScans.id, scanId));
}

export type MachineHistoryItem = {
  id: number;
  userId: number;
  namaMekanik: string | null;
  nomorKaryawan: string | null;
  kerusakan: string;
  keteranganTambahan: string | null;
  startTime: Date | null;
  finishTime: Date | null;
  durationSeconds: number | null;
  photoBeforeUrl: string | null;
  photoAfterUrl: string | null;
  status: string;
  createdAt: Date | null;
};

/** Riwayat perbaikan terbaru sebuah mesin (maksimal `limit`). */
export async function loadMachineHistory(
  machineId: number,
  request: Request,
  limit = 10,
): Promise<MachineHistoryItem[]> {
  const rows = await db
    .select(reportSelection)
    .from(workReports)
    .leftJoin(divisions, eq(workReports.divisionId, divisions.id))
    .leftJoin(machines, eq(workReports.machineId, machines.id))
    .leftJoin(users, eq(workReports.userId, users.id))
    .where(eq(workReports.machineId, machineId))
    .orderBy(desc(workReports.createdAt), desc(workReports.id))
    .limit(limit);

  return rows.map((row) => {
    const report = toReportResponse(row, request);

    return {
      id: report.id,
      userId: report.userId,
      namaMekanik: report.user.nama,
      nomorKaryawan: report.user.nomorKaryawan,
      kerusakan: report.kerusakan,
      keteranganTambahan: report.keteranganTambahan,
      startTime: report.startTime,
      finishTime: report.finishTime,
      durationSeconds: report.durationSeconds,
      photoBeforeUrl: resolvePublicFileUrl(row.photoBeforeUrl, request),
      photoAfterUrl: resolvePublicFileUrl(row.photoAfterUrl, request),
      status: report.status,
      createdAt: report.createdAt,
    };
  });
}
