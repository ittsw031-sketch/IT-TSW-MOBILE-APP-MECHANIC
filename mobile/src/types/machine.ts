import type { Machine, ReportStatus } from "./report";

/** Sesi scan QR 30 menit yang dibuat server. */
export type ScanSession = {
  id: number;
  userId: number;
  machineId: number;
  scannedCode: string;
  scannedAt: string;
  expiresAt: string;
  usedAt: string | null;
  cancelledAt: string | null;
  isExpired: boolean;
  isUsable: boolean;
};

/** Riwayat perbaikan mesin yang tampil pada layar hasil scan. */
export type MachineHistoryItem = {
  id: number;
  userId: number;
  namaMekanik: string | null;
  nomorKaryawan: string | null;
  kerusakan: string;
  keteranganTambahan: string | null;
  startTime: string | null;
  finishTime: string | null;
  durationSeconds: number | null;
  photoBeforeUrl: string | null;
  photoAfterUrl: string | null;
  status: ReportStatus;
  createdAt: string | null;
};

/** Response `POST /api/machines/scan` dan `GET /api/machines/scans/[id]`. */
export type MachineScanResult = {
  scan: ScanSession;
  machine: Machine;
  history: MachineHistoryItem[];
};
