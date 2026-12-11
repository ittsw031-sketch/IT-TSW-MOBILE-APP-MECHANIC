import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";

/**
 * Foto draft disalin ke dokumen aplikasi agar tidak hilang ketika cache
 * kamera dibersihkan sistem sebelum laporan dikirim.
 */
const DRAFT_PHOTO_DIR = "tsw-report-drafts";

function ensureDraftDirectory(): Directory {
  const directory = new Directory(Paths.document, DRAFT_PHOTO_DIR);
  directory.create({ intermediates: true, idempotent: true });
  return directory;
}

function extensionFor(
  sourceUri: string,
  mimeType: string,
  fileName: string | null,
): string {
  const candidate = fileName ?? sourceUri.split("?")[0] ?? "";

  if (/\.png$/i.test(candidate)) {
    return ".png";
  }

  if (/\.webp$/i.test(candidate)) {
    return ".webp";
  }

  if (/\.jpe?g$/i.test(candidate)) {
    return ".jpg";
  }

  if (mimeType === "image/png") {
    return ".png";
  }

  if (mimeType === "image/webp") {
    return ".webp";
  }

  return ".jpg";
}

/**
 * Salin foto hasil kamera/galeri ke document directory.
 * Mengembalikan URI permanen yang aman disimpan di draft.
 */
export async function persistDraftPhoto(params: {
  uri: string;
  side: "before" | "after";
  mimeType: string;
  fileName: string | null;
}): Promise<string> {
  if (Platform.OS === "web") {
    return params.uri;
  }

  const directory = ensureDraftDirectory();
  const extension = extensionFor(params.uri, params.mimeType, params.fileName);
  const target = new File(
    directory,
    `draft-${params.side}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}${extension}`,
  );

  await new File(params.uri).copy(target);
  return target.uri;
}

export function draftPhotoExists(uri: string): boolean {
  if (Platform.OS === "web") {
    return true;
  }

  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export function deleteDraftPhoto(uri: string | null): void {
  if (!uri || Platform.OS === "web") {
    return;
  }

  try {
    const file = new File(uri);

    if (file.exists) {
      file.delete();
    }
  } catch {
    // Kegagalan menghapus file lokal tidak perlu menghentikan alur.
  }
}
