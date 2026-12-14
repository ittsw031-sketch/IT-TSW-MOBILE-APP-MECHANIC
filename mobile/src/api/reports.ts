import { ApiError, apiRequest } from "./client";
import type {
  ReportPhotoInput,
  SubmitReportInput,
  WorkReport,
} from "@/types/report";

/**
 * Daftar laporan. Backend otomatis membatasi mekanik ke laporan miliknya.
 */
export function fetchReports(token: string): Promise<WorkReport[]> {
  return apiRequest<WorkReport[]>("/api/reports", {
    token,
    timeoutMs: 30000,
  });
}

/**
 * Upload dua foto + data laporan dapat lambat di jaringan seluler/LAN.
 * Beri waktu 120 detik agar upload besar tidak terputus terlalu cepat.
 */
const REPORT_UPLOAD_TIMEOUT_MS = 120_000;

/**
 * React Native mengirim file multipart melalui objek `{ uri, name, type }`.
 * Tipe DOM `FormData.append` tidak mengenal bentuk ini, sehingga perlu cast.
 */
function toFilePart(
  photo: ReportPhotoInput,
  side: "before" | "after",
): Blob {
  const uri = normalizePhotoFileUri(photo.uri, side);
  const mimeType = photo.mimeType?.trim() || "image/jpeg";
  const extension =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
        ? "webp"
        : "jpg";
  const fileName =
    photo.fileName?.trim() || `${side}-${Date.now()}.${extension}`;

  return {
    uri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob;
}

/**
 * Pastikan URI foto lokal memiliki skema. Path absolut Android/iOS diubah
 * menjadi `file://`, sedangkan URI sah lain (`content://`, `file://`,
 * `blob:`, `data:`, `ph://`) dibiarkan apa adanya.
 */
export function normalizePhotoFileUri(
  rawUri: string,
  side: "before" | "after",
): string {
  const label = side === "before" ? "Before" : "After";
  const uri = rawUri.trim();

  if (!uri) {
    throw new ApiError(
      0,
      "INVALID_PHOTO_URI",
      `URI foto ${label} kosong. Ambil ulang foto lalu coba lagi.`,
    );
  }

  // Windows path (jarang di mobile, tetapi aman untuk tooling/dev).
  if (/^[a-zA-Z]:[\\/]/.test(uri)) {
    return `file:///${uri.replace(/\\/g, "/")}`;
  }

  // UNC path.
  if (uri.startsWith("//")) {
    return `file:${uri}`;
  }

  // Skema URI yang sudah lengkap (file://, content://, blob:, data:, dll.).
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(uri)) {
    return uri;
  }

  if (/^(file|content|ph|assets-library|blob|data):/i.test(uri)) {
    return uri;
  }

  // Path absolut Android/iOS tanpa skema.
  if (uri.startsWith("/")) {
    return `file://${uri}`;
  }

  throw new ApiError(
    0,
    "INVALID_PHOTO_URI",
    `URI foto ${label} tidak valid (bukan path absolut atau URI berskema). Ambil ulang foto.`,
  );
}

/**
 * Kirim laporan selesai sebagai multipart/form-data.
 * Durasi dihitung backend dari `startTime` dan `finishTime`.
 */
export function submitReport(
  token: string,
  input: SubmitReportInput,
): Promise<WorkReport> {
  const form = new FormData();

  form.append("machineId", String(input.machineId));

  if (input.scanId !== null) {
    form.append("scanId", String(input.scanId));
  }

  form.append("kerusakan", input.kerusakan.trim());
  form.append("namaPelapor", input.namaPelapor.trim());
  form.append("startTime", input.startTime);
  form.append("finishTime", input.finishTime);
  form.append("status", "selesai");

  const keterangan = input.keteranganTambahan?.trim();

  if (keterangan) {
    form.append("keteranganTambahan", keterangan);
  }

  if (input.latitude !== null && input.longitude !== null) {
    form.append("latitude", input.latitude.toFixed(6));
    form.append("longitude", input.longitude.toFixed(6));
  }

  form.append("photoBeforeSource", input.photoBefore.source);
  form.append("photoAfterSource", input.photoAfter.source);
  form.append("photoBefore", toFilePart(input.photoBefore, "before"));
  form.append("photoAfter", toFilePart(input.photoAfter, "after"));

  return apiRequest<WorkReport>("/api/reports", {
    method: "POST",
    body: form,
    token,
    timeoutMs: REPORT_UPLOAD_TIMEOUT_MS,
  });
}
