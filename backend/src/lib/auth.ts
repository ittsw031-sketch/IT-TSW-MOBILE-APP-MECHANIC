import { eq } from "drizzle-orm";
import { db } from "@/db";
import { divisions, users } from "@/db/schema";
import { ApiError } from "./http";
import { verifyToken, type UserRole } from "./jwt";

export type { UserRole };

export type AuthUser = {
  id: number;
  nomorKaryawan: string;
  nama: string;
  role: UserRole;
  isActive: boolean;
  divisionId: number | null;
  division: { id: number; namaDivisi: string } | null;
  allowGalleryUpload: boolean;
  allowLocationTracking: boolean;
  allowDirectReport: boolean;
};

type ProfileRow = {
  id: number;
  nomorKaryawan: string;
  nama: string;
  role: UserRole;
  isActive: boolean;
  divisionId: number | null;
  allowGalleryUpload: boolean;
  allowLocationTracking: boolean;
  allowDirectReport: boolean;
  divisionNama: string | null;
};

const profileColumns = {
  id: users.id,
  nomorKaryawan: users.nomorKaryawan,
  nama: users.nama,
  role: users.role,
  isActive: users.isActive,
  divisionId: users.divisionId,
  allowGalleryUpload: users.allowGalleryUpload,
  allowLocationTracking: users.allowLocationTracking,
  allowDirectReport: users.allowDirectReport,
  divisionNama: divisions.namaDivisi,
} as const;

export function toAuthUser(row: ProfileRow): AuthUser {
  return {
    id: row.id,
    nomorKaryawan: row.nomorKaryawan,
    nama: row.nama,
    role: row.role,
    isActive: row.isActive,
    divisionId: row.divisionId,
    division:
      row.divisionId !== null && row.divisionNama !== null
        ? { id: row.divisionId, namaDivisi: row.divisionNama }
        : null,
    allowGalleryUpload: row.allowGalleryUpload,
    allowLocationTracking: row.allowLocationTracking,
    allowDirectReport: row.allowDirectReport,
  };
}

export async function findUserByNomorKaryawan(nomorKaryawan: string) {
  const [row] = await db
    .select({
      ...profileColumns,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .leftJoin(divisions, eq(users.divisionId, divisions.id))
    .where(eq(users.nomorKaryawan, nomorKaryawan))
    .limit(1);

  return row ?? null;
}

export async function findUserById(id: number) {
  const [row] = await db
    .select(profileColumns)
    .from(users)
    .leftJoin(divisions, eq(users.divisionId, divisions.id))
    .where(eq(users.id, id))
    .limit(1);

  return row ?? null;
}

export function getBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");

  if (!header) {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

/**
 * Verifikasi Bearer token lalu ambil profil terbaru dari database.
 * Role dan izin selalu mengikuti data DB, bukan hanya klaim di token.
 */
export async function requireAuth(request: Request): Promise<AuthUser> {
  const token = getBearerToken(request);

  if (!token) {
    throw new ApiError(
      401,
      "UNAUTHORIZED",
      "Token autentikasi tidak ditemukan.",
    );
  }

  let payload;

  try {
    payload = await verifyToken(token);
  } catch {
    throw new ApiError(
      401,
      "INVALID_TOKEN",
      "Token tidak valid atau sudah kedaluwarsa.",
    );
  }

  const userId = Number(payload.sub);

  if (!Number.isInteger(userId) || userId <= 0) {
    throw new ApiError(401, "INVALID_TOKEN", "Token tidak valid.");
  }

  const row = await findUserById(userId);

  if (!row) {
    throw new ApiError(
      401,
      "USER_NOT_FOUND",
      "Sesi tidak valid. Silakan login kembali.",
    );
  }

  if (!row.isActive) {
    throw new ApiError(
      403,
      "ACCOUNT_INACTIVE",
      "Akun Anda dinonaktifkan. Hubungi Admin Mekanik.",
    );
  }

  return toAuthUser(row);
}

export async function requireRole(
  request: Request,
  roles: UserRole[],
): Promise<AuthUser> {
  const user = await requireAuth(request);

  if (!roles.includes(user.role)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Anda tidak memiliki hak akses untuk aksi ini.",
    );
  }

  return user;
}
