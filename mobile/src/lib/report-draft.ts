import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ReportPhotoInput } from "@/types/report";

export type DraftPhoto = ReportPhotoInput;

/** Ringkasan mesin hasil scan agar layar laporan tidak perlu fetch ulang. */
export type DraftMachine = {
  id: number;
  kodeMesin: string;
  namaMesin: string;
  barcodeCode: string | null;
  machineTypeNama: string | null;
  positionNama: string | null;
  noMesin: number | null;
};

/**
 * Bentuk draft laporan yang disimpan lokal per pengguna.
 * Versi 2 menambahkan `scanId` + snapshot mesin, tetapi draft versi 1 tetap
 * dapat dimuat (key penyimpanan sengaja tidak diubah).
 */
export type ReportDraft = {
  version: 2;
  machineId: number | null;
  scanId: number | null;
  machine: DraftMachine | null;
  kerusakan: string;
  namaPelapor: string;
  keteranganTambahan: string;
  startTime: string | null;
  finishTime: string | null;
  photoBefore: DraftPhoto | null;
  photoAfter: DraftPhoto | null;
  savedAt: string;
};

const DRAFT_KEY_PREFIX = "tsw_mechanic_report_draft_v1_user_";

function draftKey(userId: number): string {
  return `${DRAFT_KEY_PREFIX}${userId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sanitizePhoto(value: unknown): DraftPhoto | null {
  if (!isRecord(value)) {
    return null;
  }

  const { uri, fileName, mimeType, source } = value;

  if (
    typeof uri !== "string" ||
    uri.length === 0 ||
    typeof fileName !== "string" ||
    typeof mimeType !== "string" ||
    (source !== "camera" && source !== "gallery")
  ) {
    return null;
  }

  return { uri, fileName, mimeType, source };
}

function sanitizeTime(value: unknown): string | null {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    return null;
  }

  return value;
}

function sanitizeMachine(value: unknown): DraftMachine | null {
  if (!isRecord(value)) {
    return null;
  }

  const { id, kodeMesin, namaMesin, barcodeCode, machineTypeNama, positionNama, noMesin } =
    value;

  if (
    typeof id !== "number" ||
    !Number.isInteger(id) ||
    id <= 0 ||
    typeof kodeMesin !== "string" ||
    typeof namaMesin !== "string"
  ) {
    return null;
  }

  return {
    id,
    kodeMesin,
    namaMesin,
    barcodeCode: typeof barcodeCode === "string" ? barcodeCode : null,
    machineTypeNama:
      typeof machineTypeNama === "string" ? machineTypeNama : null,
    positionNama: typeof positionNama === "string" ? positionNama : null,
    noMesin:
      typeof noMesin === "number" && Number.isInteger(noMesin)
        ? noMesin
        : null,
  };
}

/** Baca draft (v1 maupun v2) dan bersihkan nilai yang tidak valid. */
export async function loadDraft(userId: number): Promise<ReportDraft | null> {
  const raw = await AsyncStorage.getItem(draftKey(userId));

  if (!raw) {
    return null;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }

  if (
    !isRecord(parsed) ||
    (parsed.version !== 1 && parsed.version !== 2)
  ) {
    return null;
  }

  const machineId =
    typeof parsed.machineId === "number" && Number.isInteger(parsed.machineId)
      ? parsed.machineId
      : null;
  const scanId =
    typeof parsed.scanId === "number" && Number.isInteger(parsed.scanId)
      ? parsed.scanId
      : null;

  return {
    version: 2,
    machineId,
    scanId,
    machine: sanitizeMachine(parsed.machine),
    kerusakan: typeof parsed.kerusakan === "string" ? parsed.kerusakan : "",
    namaPelapor:
      typeof parsed.namaPelapor === "string" ? parsed.namaPelapor : "",
    keteranganTambahan:
      typeof parsed.keteranganTambahan === "string"
        ? parsed.keteranganTambahan
        : "",
    startTime: sanitizeTime(parsed.startTime),
    finishTime: sanitizeTime(parsed.finishTime),
    photoBefore: sanitizePhoto(parsed.photoBefore),
    photoAfter: sanitizePhoto(parsed.photoAfter),
    savedAt:
      typeof parsed.savedAt === "string"
        ? parsed.savedAt
        : new Date(0).toISOString(),
  };
}

export async function saveDraft(
  userId: number,
  draft: ReportDraft,
): Promise<void> {
  const payload: ReportDraft = {
    ...draft,
    version: 2,
    savedAt: new Date().toISOString(),
  };

  await AsyncStorage.setItem(draftKey(userId), JSON.stringify(payload));
}

export async function clearDraft(userId: number): Promise<void> {
  await AsyncStorage.removeItem(draftKey(userId));
}

/**
 * Draft dianggap berisi bila ada data yang benar-benar diisi pengguna.
 * Nama pelapor yang otomatis terisi dari akun tidak dihitung.
 */
export function hasMeaningfulDraft(
  draft: ReportDraft | null,
  defaultNamaPelapor?: string,
): boolean {
  if (!draft) {
    return false;
  }

  const namaBerubah =
    typeof defaultNamaPelapor === "string" &&
    draft.namaPelapor.trim() !== defaultNamaPelapor.trim();

  return (
    draft.machineId !== null ||
    draft.scanId !== null ||
    draft.kerusakan.trim().length > 0 ||
    draft.keteranganTambahan.trim().length > 0 ||
    draft.startTime !== null ||
    draft.finishTime !== null ||
    draft.photoBefore !== null ||
    draft.photoAfter !== null ||
    (defaultNamaPelapor === undefined && draft.namaPelapor.trim().length > 0) ||
    namaBerubah
  );
}
