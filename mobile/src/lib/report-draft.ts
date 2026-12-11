import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ReportPhotoInput } from "@/types/report";

export type DraftPhoto = ReportPhotoInput;

/**
 * Bentuk draft laporan yang disimpan lokal per pengguna.
 * `startTime`/`finishTime` memakai ISO string agar aman diserialisasi.
 */
export type ReportDraft = {
  version: 1;
  machineId: number | null;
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

/**
 * Baca draft dan bersihkan nilai yang tidak valid agar kerusakan data lokal
 * tidak membuat layar laporan gagal dimuat.
 */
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

  if (!isRecord(parsed) || parsed.version !== 1) {
    return null;
  }

  const machineId =
    typeof parsed.machineId === "number" && Number.isInteger(parsed.machineId)
      ? parsed.machineId
      : null;

  return {
    version: 1,
    machineId,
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
      typeof parsed.savedAt === "string" ? parsed.savedAt : new Date(0).toISOString(),
  };
}

export async function saveDraft(
  userId: number,
  draft: ReportDraft,
): Promise<void> {
  const payload: ReportDraft = {
    ...draft,
    version: 1,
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
