import { NextResponse } from "next/server";
import { ZodError } from "zod";

/**
 * Header CORS + no-store untuk seluruh response API.
 * Autentikasi memakai Bearer token (bukan cookie), sehingga origin "*" aman
 * dipakai dan tidak memerlukan kredensial browser.
 */
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Expose-Headers": "Content-Disposition",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
} as const;

export type ErrorBody = {
  code: string;
  message: string;
  details?: unknown;
};

/**
 * Error yang aman dikembalikan ke client dengan status HTTP eksplisit.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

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
  }
}

export function apiSuccess<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(
    { data },
    { status, headers: CORS_HEADERS },
  );
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): NextResponse {
  const error: ErrorBody = { code, message };

  if (details !== undefined) {
    error.details = details;
  }

  return NextResponse.json(
    { error },
    { status, headers: CORS_HEADERS },
  );
}

export function validationError(error: ZodError): NextResponse {
  return apiError(
    400,
    "VALIDATION_ERROR",
    "Data yang dikirim tidak valid.",
    error.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      message: issue.message,
    })),
  );
}

export function apiNoContent(): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export function preflight(): NextResponse {
  return apiNoContent();
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(
      400,
      "INVALID_JSON",
      "Body request harus berupa JSON yang valid.",
    );
  }
}

export type ApiHandler<Context = unknown> = (
  request: Request,
  context?: Context,
) => Promise<Response>;

/**
 * Membungkus route handler: seluruh error dipetakan ke response JSON
 * dengan header CORS dan Cache-Control: no-store.
 *
 * `Context` dipakai route dinamis, mis. `{ params: Promise<{ id: string }> }`.
 * Parameter context dibuat opsional agar route statis tetap kompatibel
 * dengan validator route Next.js.
 */
export function apiRoute<Context = unknown>(
  handler: (request: Request, context: Context) => Promise<Response>,
): ApiHandler<Context> {
  return async (request, context) => {
    try {
      return await handler(request, context as Context);
    } catch (error) {
      if (error instanceof ApiError) {
        return apiError(error.status, error.code, error.message, error.details);
      }

      if (error instanceof ZodError) {
        return validationError(error);
      }

      console.error("[api] unhandled error:", error);
      return apiError(
        500,
        "INTERNAL_ERROR",
        "Terjadi kesalahan pada server.",
      );
    }
  };
}
