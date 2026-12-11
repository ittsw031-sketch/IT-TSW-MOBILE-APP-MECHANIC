import { ApiError } from "./http";

/**
 * Parse ID dari segmen URL. ID tidak valid dianggap 400 (bukan 404), karena
 * nilainya memang tidak bisa dipakai untuk mencari resource.
 */
export function parseIdParam(raw: string, label = "ID"): number {
  if (!/^\d+$/.test(raw)) {
    throw new ApiError(400, "INVALID_ID", `${label} tidak valid.`);
  }

  const id = Number(raw);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError(400, "INVALID_ID", `${label} tidak valid.`);
  }

  return id;
}

type MysqlErrorInfo = {
  code?: string;
  errno?: number;
};

/**
 * Drizzle dapat membungkus error driver di `cause`, jadi telusuri beberapa
 * level agar kode MySQL tetap terdeteksi.
 */
function extractMysqlError(error: unknown): MysqlErrorInfo | null {
  let current: unknown = error;

  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (typeof current !== "object" || current === null) {
      return null;
    }

    const record = current as {
      code?: unknown;
      errno?: unknown;
      cause?: unknown;
    };

    if (typeof record.code === "string" || typeof record.errno === "number") {
      return {
        code: typeof record.code === "string" ? record.code : undefined,
        errno: typeof record.errno === "number" ? record.errno : undefined,
      };
    }

    current = record.cause;
  }

  return null;
}

export function isDuplicateEntryError(error: unknown): boolean {
  const mysqlError = extractMysqlError(error);
  return mysqlError?.code === "ER_DUP_ENTRY" || mysqlError?.errno === 1062;
}

export function isForeignKeyError(error: unknown): boolean {
  const mysqlError = extractMysqlError(error);

  return (
    mysqlError?.code === "ER_ROW_IS_REFERENCED_2" ||
    mysqlError?.code === "ER_NO_REFERENCED_ROW_2" ||
    mysqlError?.errno === 1451 ||
    mysqlError?.errno === 1452
  );
}
