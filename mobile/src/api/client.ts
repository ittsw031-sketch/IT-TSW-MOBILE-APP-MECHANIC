/**
 * Base URL API dibaca dari environment Expo.
 * Ubah nilai `EXPO_PUBLIC_API_URL` di `.env` tanpa menyentuh kode.
 */
const rawBaseUrl = process.env.EXPO_PUBLIC_API_URL ?? "";

export const API_BASE_URL = rawBaseUrl.trim().replace(/\/+$/, "");

/** Bentuk error envelope backend: `{ error: { code, message, details? } }`. */
type ErrorEnvelope = {
  code?: unknown;
  message?: unknown;
  details?: unknown;
};

/** Opsi umum untuk seluruh request API. */
export type ApiRequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  token?: string | null;
  headers?: Record<string, string>;
  timeoutMs?: number;
};

/**
 * Error API yang membawa status HTTP, kode, pesan, dan error per field.
 * Status `0` dipakai untuk kegagalan jaringan/konfigurasi di sisi klien.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly fieldErrors: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.fieldErrors = extractFieldErrors(details);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFormDataBody(value: unknown): value is FormData {
  return typeof FormData !== "undefined" && value instanceof FormData;
}

/**
 * Backend mengirim `details` berupa `{ field, message }[]` untuk error
 * validasi. Ubah menjadi map agar mudah ditampilkan di form.
 */
function extractFieldErrors(details: unknown): Record<string, string> {
  const result: Record<string, string> = {};

  if (!Array.isArray(details)) {
    return result;
  }

  for (const item of details) {
    if (!isRecord(item)) {
      continue;
    }

    const { field, message } = item;

    if (typeof field === "string" && typeof message === "string") {
      result[field] = message;
    }
  }

  return result;
}

function parseJson(text: string): unknown {
  if (text.length === 0) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function toApiError(status: number, payload: unknown): ApiError {
  const error =
    isRecord(payload) && isRecord(payload.error)
      ? (payload.error as ErrorEnvelope)
      : undefined;
  const code = typeof error?.code === "string" ? error.code : "HTTP_ERROR";
  const message =
    typeof error?.message === "string"
      ? error.message
      : `Permintaan gagal (HTTP ${status}).`;

  return new ApiError(status, code, message, error?.details);
}

function parseSuccess<T>(status: number, payload: unknown): T {
  // DELETE berhasil mengembalikan 204 tanpa body/envelope.
  if (status === 204) {
    return undefined as T;
  }

  if (!isRecord(payload) || !("data" in payload)) {
    throw new ApiError(
      status,
      "INVALID_RESPONSE",
      "Respons server tidak sesuai format yang diharapkan.",
    );
  }

  return payload.data as T;
}

type FormDataRequestOptions = {
  method: NonNullable<ApiRequestOptions["method"]>;
  token?: string | null;
  headers?: Record<string, string>;
  timeoutMs: number;
};

/**
 * React Native fetch + FormData dapat gagal untuk upload file di sebagian
 * perangkat. XMLHttpRequest dipakai khusus body FormData karena implementasi
 * native-nya menangani file `{ uri, name, type }` dan multipart boundary
 * dengan lebih andal.
 */
function sendFormDataRequest<T>(
  url: string,
  formData: FormData,
  options: FormDataRequestOptions,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const fail = (error: ApiError) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    const succeed = (value: T) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };

    try {
      xhr.open(options.method, url, true);
    } catch {
      fail(new ApiError(0, "INVALID_URL", "Alamat API tidak valid."));
      return;
    }

    xhr.timeout = options.timeoutMs;

    try {
      xhr.setRequestHeader("Accept", "application/json");

      if (options.token) {
        xhr.setRequestHeader("Authorization", `Bearer ${options.token}`);
      }

      for (const [key, value] of Object.entries(options.headers ?? {})) {
        // Jangan set Content-Type manual: XHR harus membuat boundary multipart.
        if (key.toLowerCase() === "content-type") {
          continue;
        }

        xhr.setRequestHeader(key, value);
      }
    } catch {
      fail(
        new ApiError(
          0,
          "REQUEST_ERROR",
          "Header permintaan tidak dapat disiapkan.",
        ),
      );
      return;
    }

    xhr.onload = () => {
      const status = xhr.status;

      if (status === 0) {
        fail(
          new ApiError(
            0,
            "NETWORK_ERROR",
            "Tidak dapat terhubung ke server. Periksa koneksi dan alamat API.",
          ),
        );
        return;
      }

      const payload = parseJson(
        typeof xhr.responseText === "string" ? xhr.responseText : "",
      );

      if (status < 200 || status >= 300) {
        fail(toApiError(status, payload));
        return;
      }

      try {
        succeed(parseSuccess<T>(status, payload));
      } catch (error) {
        fail(
          error instanceof ApiError
            ? error
            : new ApiError(
                status,
                "INVALID_RESPONSE",
                "Respons server tidak sesuai format yang diharapkan.",
              ),
        );
      }
    };

    xhr.onerror = () => {
      fail(
        new ApiError(
          0,
          "NETWORK_ERROR",
          "Tidak dapat terhubung ke server. Periksa koneksi dan alamat API.",
        ),
      );
    };

    xhr.ontimeout = () => {
      fail(
        new ApiError(
          0,
          "TIMEOUT",
          "Unggah ke server terlalu lama. Periksa jaringan lalu coba lagi.",
        ),
      );
    };

    xhr.onabort = () => {
      fail(new ApiError(0, "ABORTED", "Permintaan dibatalkan."));
    };

    try {
      xhr.send(formData);
    } catch {
      fail(
        new ApiError(
          0,
          "NETWORK_ERROR",
          "Tidak dapat mengirim file ke server. Periksa koneksi dan file foto.",
        ),
      );
    }
  });
}

/**
 * Request terpusat ke backend.
 *
 * - Menambahkan header `Authorization: Bearer <token>` bila token tersedia.
 * - Mengurai envelope sukses `{ data }` dan error `{ error }`.
 * - Memberi pesan berbahasa Indonesia untuk kegagalan jaringan/timeout.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      0,
      "API_URL_MISSING",
      "Alamat API belum dikonfigurasi. Isi EXPO_PUBLIC_API_URL pada file .env.",
    );
  }

  if (!path.startsWith("/")) {
    throw new ApiError(0, "INVALID_PATH", "Path API tidak valid.");
  }

  const { method = "GET", body, token, headers, timeoutMs = 20000 } = options;

  // Upload file multipart memakai XHR; fetch tetap dipakai untuk JSON.
  if (isFormDataBody(body)) {
    return sendFormDataRequest<T>(`${API_BASE_URL}${path}`, body, {
      method,
      token,
      headers,
      timeoutMs,
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = parseJson(await response.text());

    if (!response.ok) {
      throw toApiError(response.status, payload);
    }

    return parseSuccess<T>(response.status, payload);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiError(
        0,
        "TIMEOUT",
        "Koneksi ke server terlalu lama. Periksa jaringan lalu coba lagi.",
      );
    }

    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Tidak dapat terhubung ke server. Periksa koneksi dan alamat API.",
    );
  } finally {
    clearTimeout(timeout);
  }
}

/** Susun URL absolut untuk endpoint/file backend. */
export function buildApiUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
