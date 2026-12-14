import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { divisions, machines, users, workReports } from "@/db/schema";
import { requireAuth, type AuthUser } from "@/lib/auth";
import { ApiError, apiRoute, apiSuccess, preflight } from "@/lib/http";
import {
  markScanUsed,
  requireUsableScan,
} from "@/lib/machine-scans";
import { parseReportForm, readReportForm } from "@/lib/report-form";
import {
  computeDurationSeconds,
  computePhotoSource,
  findReportById,
  reportSelection,
  toReportResponse,
} from "@/lib/reports";
import {
  deleteStoredFileByPublicPath,
  saveReportPhoto,
  type PhotoInputSource,
} from "@/lib/storage";

type SavedPhoto = { relativePath: string; publicPath: string };

function ensureRequiredCreateFields(parsed: ReturnType<typeof parseReportForm>) {
  const missing: { field: string; message: string }[] = [];

  if (parsed.machineId === undefined) {
    missing.push({ field: "machineId", message: "Mesin wajib dipilih." });
  }

  if (parsed.kerusakan === undefined) {
    missing.push({ field: "kerusakan", message: "Kerusakan wajib diisi." });
  }

  if (parsed.namaPelapor === undefined) {
    missing.push({ field: "namaPelapor", message: "Nama pelapor wajib diisi." });
  }

  if (missing.length > 0) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Data laporan belum lengkap.",
      missing,
    );
  }
}

async function ensureMachineExists(machineId: number): Promise<void> {
  const [machine] = await db
    .select({ id: machines.id })
    .from(machines)
    .where(eq(machines.id, machineId))
    .limit(1);

  if (!machine) {
    throw new ApiError(
      400,
      "INVALID_MACHINE",
      "Mesin yang dipilih tidak ditemukan.",
    );
  }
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

function buildReportKey(userId: number): string {
  return `report-${userId}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

async function cleanupSavedPhotos(photos: SavedPhoto[]): Promise<void> {
  await Promise.all(
    photos.map((photo) => deleteStoredFileByPublicPath(photo.publicPath)),
  );
}

export const GET = apiRoute(async (request) => {
  const user = await requireAuth(request);

  let query = db
    .select(reportSelection)
    .from(workReports)
    .leftJoin(divisions, eq(workReports.divisionId, divisions.id))
    .leftJoin(machines, eq(workReports.machineId, machines.id))
    .leftJoin(users, eq(workReports.userId, users.id))
    .$dynamic();

  if (user.role !== "admin") {
    query = query.where(eq(workReports.userId, user.id));
  }

  const rows = await query.orderBy(
    desc(workReports.createdAt),
    desc(workReports.id),
  );

  return apiSuccess(rows.map((row) => toReportResponse(row, request)));
});

export const POST = apiRoute(async (request) => {
  const user = await requireAuth(request);
  const form = await readReportForm(request);
  const parsed = parseReportForm(form);

  ensureRequiredCreateFields(parsed);

  const status = parsed.status ?? "selesai";
  const machineId = parsed.machineId as number;
  const kerusakan = parsed.kerusakan as string;
  const namaPelapor = parsed.namaPelapor as string;

  await ensureMachineExists(machineId);

  // Scan QR wajib, kecuali akun diberi ACC Admin (`allow_direct_report`).
  let scanId: number | null = null;
  let scanSource: "scan" | "admin_override" | "legacy" = "legacy";

  if (parsed.scanId !== undefined) {
    const scan = await requireUsableScan(parsed.scanId, user.id);

    if (scan.machineId !== machineId) {
      throw new ApiError(
        400,
        "SCAN_MACHINE_MISMATCH",
        "Mesin pada sesi scan berbeda dengan mesin yang dipilih.",
      );
    }

    scanId = scan.id;
    scanSource = "scan";
  } else if (user.role === "admin" || user.allowDirectReport) {
    scanSource = "admin_override";
  } else {
    throw new ApiError(
      403,
      "SCAN_REQUIRED",
      "Pindai QR mesin terlebih dahulu, atau minta Admin memberikan izin laporan langsung.",
    );
  }

  if (parsed.finishTime && !parsed.startTime) {
    throw new ApiError(
      400,
      "INVALID_TIME_RANGE",
      "Waktu selesai tidak boleh diisi tanpa waktu mulai.",
    );
  }

  if (status === "selesai") {
    if (!parsed.startTime || !parsed.finishTime) {
      throw new ApiError(
        400,
        "TIME_REQUIRED",
        "Waktu mulai dan waktu selesai wajib diisi untuk laporan yang selesai.",
      );
    }

    if (!parsed.photoBefore || !parsed.photoAfter) {
      throw new ApiError(
        400,
        "PHOTO_REQUIRED",
        "Foto sebelum dan sesudah wajib diunggah sebelum laporan dikirim.",
      );
    }
  }

  const photoBeforeSource = parsed.photoBefore
    ? (parsed.photoBeforeSource ?? "camera")
    : null;
  const photoAfterSource = parsed.photoAfter
    ? (parsed.photoAfterSource ?? "camera")
    : null;

  ensurePhotoPermission(user, photoBeforeSource ?? undefined);
  ensurePhotoPermission(user, photoAfterSource ?? undefined);

  const durationSeconds =
    parsed.startTime && parsed.finishTime
      ? computeDurationSeconds(parsed.startTime, parsed.finishTime)
      : null;

  const photoSource =
    computePhotoSource(photoBeforeSource, photoAfterSource) ?? "camera";

  const reportKey = buildReportKey(user.id);
  const savedPhotos: SavedPhoto[] = [];

  try {
    const before = parsed.photoBefore
      ? await saveReportPhoto({
          file: parsed.photoBefore,
          userId: user.id,
          side: "before",
          source: photoBeforeSource ?? "camera",
          reportKey,
        })
      : null;

    if (before) {
      savedPhotos.push(before);
    }

    const after = parsed.photoAfter
      ? await saveReportPhoto({
          file: parsed.photoAfter,
          userId: user.id,
          side: "after",
          source: photoAfterSource ?? "camera",
          reportKey,
        })
      : null;

    if (after) {
      savedPhotos.push(after);
    }

    const [inserted] = await db
      .insert(workReports)
      .values({
        userId: user.id,
        nomorKaryawan: user.nomorKaryawan,
        divisionId: user.divisionId,
        machineId,
        scanId,
        scanSource,
        namaPelapor,
        kerusakan,
        keteranganTambahan: parsed.keteranganTambahan ?? null,
        startTime: parsed.startTime ?? null,
        finishTime: parsed.finishTime ?? null,
        durationSeconds,
        photoBeforeUrl: before?.publicPath ?? null,
        photoAfterUrl: after?.publicPath ?? null,
        photoSource,
        latitude: parsed.latitude?.toFixed(6) ?? null,
        longitude: parsed.longitude?.toFixed(6) ?? null,
        status,
      })
      .$returningId();

    if (scanId !== null) {
      await markScanUsed(scanId);
    }

    const created = await findReportById(inserted.id, request);

    return apiSuccess(created, 201);
  } catch (error) {
    await cleanupSavedPhotos(savedPhotos);
    throw error;
  }
});

export const OPTIONS = preflight;
