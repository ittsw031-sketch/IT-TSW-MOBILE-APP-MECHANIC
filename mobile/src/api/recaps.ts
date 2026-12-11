import { fetch as expoFetch } from "expo/fetch";
import { Directory, File, Paths } from "expo-file-system";

import { API_BASE_URL, ApiError, apiRequest } from "./client";
import { recapSearchParams } from "@/lib/recap-params";
import type {
  PerformanceResponse,
  RecapQueryParams,
  RecapResponse,
} from "@/types/recap";

export type ExportFormat = "excel" | "pdf";

export type DownloadedExport = {
  uri: string;
  fileName: string;
  mimeType: string;
};

const EXPORT_MIME: Record<ExportFormat, string> = {
  excel:
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

const EXPORT_PATH: Record<ExportFormat, string> = {
  excel: "/api/exports/excel",
  pdf: "/api/exports/pdf",
};

/** Susun query string sesuai kontrak filter backend. */
export { recapSearchParams } from "@/lib/recap-params";

export function fetchRecap(
  token: string,
  params: RecapQueryParams,
): Promise<RecapResponse> {
  return apiRequest<RecapResponse>(
    `/api/recaps?${recapSearchParams(params)}`,
    { token, timeoutMs: 30000 },
  );
}

export function fetchPerformance(
  token: string,
  params: RecapQueryParams,
): Promise<PerformanceResponse> {
  return apiRequest<PerformanceResponse>(
    `/api/analytics/performance?${recapSearchParams(params)}`,
    { token, timeoutMs: 30000 },
  );
}

function extractFileName(
  disposition: string | null,
  fallback: string,
): string {
  if (disposition) {
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);

    if (match?.[1]) {
      try {
        return decodeURIComponent(match[1]).replace(/[\\/:*?"<>|]/g, "_");
      } catch {
        return match[1].replace(/[\\/:*?"<>|]/g, "_");
      }
    }
  }

  return fallback.replace(/[\\/:*?"<>|]/g, "_");
}

async function readExportError(response: Response): Promise<string> {
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as {
      error?: { message?: unknown };
    };

    if (typeof parsed.error?.message === "string") {
      return parsed.error.message;
    }
  } catch {
    // Abaikan body error yang bukan JSON.
  }

  return `Unduhan gagal (HTTP ${response.status}).`;
}

/**
 * Unduh file export dengan header Bearer, simpan ke cache, lalu kembalikan
 * URI lokal agar dapat dibagikan lewat expo-sharing.
 */
export async function downloadRecapExport(
  token: string,
  params: RecapQueryParams,
  format: ExportFormat,
): Promise<DownloadedExport> {
  const response = await expoFetch(
    `${API_BASE_URL}${EXPORT_PATH[format]}?${recapSearchParams(params)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    const message = await readExportError(response);
    throw new ApiError(response.status, "EXPORT_FAILED", message);
  }

  const fallbackName = `rekap-${params.period}-${params.date ?? params.from ?? "periode"}.${format === "excel" ? "xlsx" : "pdf"}`;
  const fileName = extractFileName(
    response.headers.get("content-disposition"),
    fallbackName,
  );
  const directory = new Directory(Paths.cache, "tsw-exports");
  directory.create({ intermediates: true, idempotent: true });
  const file = new File(directory, fileName);

  if (file.exists) {
    file.delete();
  }

  await file.write(new Uint8Array(await response.arrayBuffer()));

  return {
    uri: file.uri,
    fileName,
    mimeType: EXPORT_MIME[format],
  };
}
