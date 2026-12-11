import { eq } from "drizzle-orm";
import { db } from "@/db";
import { machines, workReports } from "@/db/schema";
import { requireAuth, type AuthUser } from "@/lib/auth";
import { ApiError, apiRoute, apiSuccess, preflight } from "@/lib/http";
import { parseReportForm, readReportForm } from "@/lib/report-form";
import {
  computeDurationSeconds,
  computePhotoSource,
  findReportById,
  findReportRecordById,
  getEffectivePhotoSource,
} from "@/lib/reports";
import {
  deleteStoredFileByPublicPath,
  saveReportPhoto,
  type PhotoInputSource,
} from "@/lib/storage";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type SavedPhoto = { relativePath: string; publicPath: string };

function parseReportId(raw: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new ApiError(400, "INVALID_ID", "ID laporan tidak valid.");
  }

  const id = Number(raw);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError(400, "INVALID_ID", "ID laporan tidak valid.");
  }

  return id;
}

function ensurePhotoPermission(
  user: AuthUser,
  source: PhotoInputSource | undefined,
): void {
  if (source === "gallery" && !user.allowGalleryUpload) {
    throw new ApiError(
      403,
      "GALLERY_NOT_ALLOWED",
      "Upload foto dari galeri tidak diizinkan untuk akun Anda.",
    );
  }
}

export const PUT = apiRoute(async (request, context: RouteContext) => {
  const user = await requireAuth(request);
  const { id: rawId } = await context.params;
  const id = parseReportId(rawId);

  const record = await findReportRecordById(id);

  if (!record) {
    throw new ApiError(404, "REPORT_NOT_FOUND", "Laporan tidak ditemukan.");
  }

  if (user.role !== "admin" && record.userId !== user.id) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Anda tidak memiliki hak akses untuk mengubah laporan ini.",
    );
  }

  const form = await readReportForm(request);
  const parsed = parseReportForm(form);

  const hasChanges =
    parsed.machineId !== undefined ||
    parsed.kerusakan !== undefined ||
    parsed.namaPelapor !== undefined ||
    parsed.keteranganTambahan !== undefined ||
    parsed.startTime !== undefined ||
    parsed.finishTime !== undefined ||
    parsed.latitude !== undefined ||
    parsed.longitude !== undefined ||
    parsed.status !== undefined ||
    parsed.photoBefore !== null ||
    parsed.photoAfter !== null;

  if (!hasChanges) {
    throw new ApiError(
      400,
      "NO_CHANGES",
      "Tidak ada data laporan yang diubah.",
    );
  }

  if (parsed.machineId !== undefined) {
    const [machine] = await db
      .select({ id: machines.id })
      .from(machines)
      .where(eq(machines.id, parsed.machineId))
      .limit(1);

    if (!machine) {
      throw new ApiError(
        400,
        "INVALID_MACHINE",
        "Mesin yang dipilih tidak ditemukan.",
      );
    }
  }

  const machineId = parsed.machineId ?? record.machineId;
  const kerusakan = parsed.kerusakan ?? record.kerusakan;
  const namaPelapor = parsed.namaPelapor ?? record.namaPelapor;
  const keteranganTambahan =
    parsed.keteranganTambahan !== undefined
      ? parsed.keteranganTambahan
      : record.keteranganTambahan;

  const startTime =
    parsed.startTime !== undefined ? parsed.startTime : record.startTime;
  const finishTime =
    parsed.finishTime !== undefined ? parsed.finishTime : record.finishTime;
  const status =
    parsed.status ??
    (record.status === "draft" ? "in_progress" : record.status);

  if (finishTime && !startTime) {
    throw new ApiError(
      400,
      "INVALID_TIME_RANGE",
      "Waktu selesai tidak boleh diisi tanpa waktu mulai.",
    );
  }

  if (status === "selesai" && (!startTime || !finishTime)) {
    throw new ApiError(
      400,
      "TIME_REQUIRED",
      "Waktu mulai dan waktu selesai wajib diisi untuk laporan yang selesai.",
    );
  }

  if (
    status === "selesai" &&
    ((!parsed.photoBefore && !record.photoBeforeUrl) ||
      (!parsed.photoAfter && !record.photoAfterUrl))
  ) {
    throw new ApiError(
      400,
      "PHOTO_REQUIRED",
      "Foto sebelum dan sesudah wajib tersedia sebelum laporan selesai.",
    );
  }

  const newBeforeSource = parsed.photoBefore
    ? (parsed.photoBeforeSource ?? "camera")
    : undefined;
  const newAfterSource = parsed.photoAfter
    ? (parsed.photoAfterSource ?? "camera")
    : undefined;

  ensurePhotoPermission(user, newBeforeSource);
  ensurePhotoPermission(user, newAfterSource);

  const beforeSource = parsed.photoBefore
    ? newBeforeSource ?? "camera"
    : getEffectivePhotoSource(record.photoBeforeUrl, record.photoSource);
  const afterSource = parsed.photoAfter
    ? newAfterSource ?? "camera"
    : getEffectivePhotoSource(record.photoAfterUrl, record.photoSource);

  const photoSource =
    computePhotoSource(beforeSource, afterSource) ?? record.photoSource;

  const durationSeconds =
    startTime && finishTime
      ? computeDurationSeconds(startTime, finishTime)
      : null;

  const reportKey = `report-${record.id}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  const savedPhotos: SavedPhoto[] = [];
  let previousBefore: string | null = null;
  let previousAfter: string | null = null;

  try {
    let photoBeforeUrl = record.photoBeforeUrl;
    let photoAfterUrl = record.photoAfterUrl;

    if (parsed.photoBefore) {
      const saved = await saveReportPhoto({
        file: parsed.photoBefore,
        userId: record.userId,
        side: "before",
        source: newBeforeSource ?? "camera",
        reportKey,
      });

      savedPhotos.push(saved);
      previousBefore = record.photoBeforeUrl;
      photoBeforeUrl = saved.publicPath;
    }

    if (parsed.photoAfter) {
      const saved = await saveReportPhoto({
        file: parsed.photoAfter,
        userId: record.userId,
        side: "after",
        source: newAfterSource ?? "camera",
        reportKey,
      });

      savedPhotos.push(saved);
      previousAfter = record.photoAfterUrl;
      photoAfterUrl = saved.publicPath;
    }

    await db
      .update(workReports)
      .set({
        machineId,
        kerusakan,
        namaPelapor,
        keteranganTambahan,
        startTime,
        finishTime,
        durationSeconds,
        photoBeforeUrl,
        photoAfterUrl,
        photoSource,
        latitude:
          parsed.latitude !== undefined
            ? parsed.latitude.toFixed(6)
            : record.latitude,
        longitude:
          parsed.longitude !== undefined
            ? parsed.longitude.toFixed(6)
            : record.longitude,
        status,
      })
      .where(eq(workReports.id, id));
  } catch (error) {
    await Promise.all(
      savedPhotos.map((photo) =>
        deleteStoredFileByPublicPath(photo.publicPath),
      ),
    );
    throw error;
  }

  // File lama baru dihapus setelah update database berhasil.
  await Promise.all([
    previousBefore ? deleteStoredFileByPublicPath(previousBefore) : null,
    previousAfter ? deleteStoredFileByPublicPath(previousAfter) : null,
  ]);

  const updated = await findReportById(id, request);

  return apiSuccess(updated);
});

export const OPTIONS = preflight;
