import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";
import { ApiError } from "./http";

/**
 * Penyimpanan foto memakai filesystem lokal (opsi A):
 *   backend/storage/uploads
 * URL yang disimpan di database berupa path relatif `/api/files/...`, sehingga
 * domain backend dapat berubah tanpa menulis ulang data foto.
 */

export const MAX_PHOTO_SIZE = 10 * 1024 * 1024;

export type PhotoInputSource = "camera" | "gallery";

type ImageType = {
  extension: "jpg" | "png" | "webp";
};

function detectImageType(buffer: Buffer): ImageType | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { extension: "png" };
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { extension: "jpg" };
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { extension: "webp" };
  }

  return null;
}

export function getUploadRoot(): string {
  // Folder upload bersifat dinamis (env), jadi jangan ikut ditelusuri
  // Turbopack saat build agar seluruh proyek tidak terbawa ke output server.
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), env.UPLOAD_DIR);
}

function resolveWithinUploadRoot(relativePath: string): string {
  const root = getUploadRoot();
  const absolutePath = path.resolve(
    /* turbopackIgnore: true */ root,
    relativePath,
  );

  if (
    absolutePath !== root &&
    !absolutePath.startsWith(root + path.sep)
  ) {
    throw new ApiError(400, "INVALID_FILE_PATH", "Path file tidak valid.");
  }

  return absolutePath;
}

/**
 * Mengubah segmen URL `/api/files/[...path]` menjadi path absolut yang aman.
 * Segmen berbahaya (`..`, garis miring, null byte) ditolak sebagai 404.
 */
export function resolveStoredFilePath(segments: string[]): string {
  if (segments.length === 0) {
    throw new ApiError(404, "FILE_NOT_FOUND", "File tidak ditemukan.");
  }

  for (const segment of segments) {
    if (
      !segment ||
      segment === "." ||
      segment === ".." ||
      segment.includes("/") ||
      segment.includes("\\") ||
      segment.includes("\0")
    ) {
      throw new ApiError(404, "FILE_NOT_FOUND", "File tidak ditemukan.");
    }
  }

  return resolveWithinUploadRoot(path.join(...segments));
}

export function toPublicFilePath(relativePath: string): string {
  return `/api/files/${relativePath.split(path.sep).join("/")}`;
}

export async function saveReportPhoto(params: {
  file: File;
  userId: number;
  side: "before" | "after";
  source: PhotoInputSource;
  reportKey: string;
}): Promise<{ relativePath: string; publicPath: string }> {
  const { file, userId, side, source, reportKey } = params;

  if (file.size === 0) {
    throw new ApiError(400, "INVALID_PHOTO", "File foto kosong.");
  }

  if (file.size > MAX_PHOTO_SIZE) {
    throw new ApiError(
      400,
      "PHOTO_TOO_LARGE",
      "Ukuran setiap foto maksimal 10 MB.",
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const imageType = detectImageType(buffer);

  if (!imageType) {
    throw new ApiError(
      400,
      "INVALID_PHOTO_TYPE",
      "Foto harus berformat JPEG, PNG, atau WebP.",
    );
  }

  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const fileName = `${reportKey}-${side}-${source}.${imageType.extension}`;
  const relativePath = path.join(
    "reports",
    String(userId),
    year,
    month,
    fileName,
  );
  const absolutePath = resolveWithinUploadRoot(relativePath);

  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, buffer, { flag: "wx" });

  return {
    relativePath,
    publicPath: toPublicFilePath(relativePath),
  };
}

export async function saveMachinePhoto(params: {
  file: File;
  machineId: number;
}): Promise<{ relativePath: string; publicPath: string }> {
  const { file, machineId } = params;

  if (file.size === 0) {
    throw new ApiError(400, "INVALID_PHOTO", "File foto kosong.");
  }

  if (file.size > MAX_PHOTO_SIZE) {
    throw new ApiError(
      400,
      "PHOTO_TOO_LARGE",
      "Ukuran foto mesin maksimal 10 MB.",
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const imageType = detectImageType(buffer);

  if (!imageType) {
    throw new ApiError(
      400,
      "INVALID_PHOTO_TYPE",
      "Foto harus berformat JPEG, PNG, atau WebP.",
    );
  }

  const fileName = `machine-${machineId}-${Date.now().toString(36)}.${
    imageType.extension
  }`;
  const relativePath = path.join("machines", String(machineId), fileName);
  const absolutePath = resolveWithinUploadRoot(relativePath);

  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, buffer, { flag: "wx" });

  return {
    relativePath,
    publicPath: toPublicFilePath(relativePath),
  };
}

function relativePathFromPublicPath(value: string | null): string | null {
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

  const prefix = "/api/files/";

  if (!pathname.startsWith(prefix)) {
    return null;
  }

  try {
    return decodeURIComponent(pathname.slice(prefix.length));
  } catch {
    return null;
  }
}

/**
 * Hapus file lama saat foto diganti. Bersifat best-effort: kegagalan hapus
 * tidak boleh menggagalkan update laporan.
 */
export async function deleteStoredFileByPublicPath(
  publicPath: string | null,
): Promise<void> {
  const relativePath = relativePathFromPublicPath(publicPath);

  if (!relativePath) {
    return;
  }

  try {
    await unlink(resolveWithinUploadRoot(relativePath));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn("[storage] gagal menghapus file:", publicPath, error);
    }
  }
}

export function getFileContentType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();

  switch (extension) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    default:
      return "application/octet-stream";
  }
}
