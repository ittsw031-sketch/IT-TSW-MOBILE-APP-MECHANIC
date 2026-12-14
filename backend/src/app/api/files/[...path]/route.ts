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
 * Menyajikan file upload (`reports/*` dan `machines/*`).
 * Semua pengguna yang sudah login boleh membuka foto laporan maupun foto mesin;
 * visibilitas data JSON laporan tetap diatur di endpoint laporan.
 */
export const GET = apiRoute(async (request, context: RouteContext) => {
  await requireAuth(request);
  const { path: segments } = await context.params;
  const bucket = segments[0];

  if (
    segments.length < 2 ||
    (bucket !== "reports" && bucket !== "machines")
  ) {
    throw new ApiError(404, "FILE_NOT_FOUND", "File tidak ditemukan.");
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
