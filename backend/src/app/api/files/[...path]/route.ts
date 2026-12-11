import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { ApiError, CORS_HEADERS, apiRoute, preflight } from "@/lib/http";
import {
  getFileContentType,
  resolveStoredFilePath,
} from "@/lib/storage";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

/**
 * Menyajikan foto laporan dari `backend/storage/uploads`.
 * URL tetap memerlukan JWT; mekanik hanya boleh membuka foto miliknya sendiri,
 * sedangkan admin boleh membuka semua foto.
 */
export const GET = apiRoute(async (request, context: RouteContext) => {
  const user = await requireAuth(request);
  const { path: segments } = await context.params;

  if (segments.length < 2 || segments[0] !== "reports") {
    throw new ApiError(404, "FILE_NOT_FOUND", "File tidak ditemukan.");
  }

  const ownerId = Number(segments[1]);

  if (
    user.role !== "admin" &&
    (!Number.isSafeInteger(ownerId) || ownerId !== user.id)
  ) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Anda tidak memiliki hak akses untuk membuka file ini.",
    );
  }

  const absolutePath = resolveStoredFilePath(segments);

  let info;
  let buffer: Buffer;

  try {
    info = await stat(absolutePath);

    if (!info.isFile()) {
      throw new ApiError(404, "FILE_NOT_FOUND", "File tidak ditemukan.");
    }

    buffer = await readFile(absolutePath);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new ApiError(404, "FILE_NOT_FOUND", "File tidak ditemukan.");
    }

    throw error;
  }

  const fileName = path.basename(absolutePath).replace(/["\\\r\n]/g, "_");

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": getFileContentType(absolutePath),
      "Content-Length": String(buffer.length),
      "Content-Disposition": `inline; filename="${fileName}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const OPTIONS = preflight;
