import { eq } from "drizzle-orm";
import { db } from "@/db";
import { divisions, users } from "@/db/schema";
import type { UserRole } from "./auth";

export type UserResponse = {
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
  createdAt: Date | null;
};

type UserRow = {
  id: number;
  nomorKaryawan: string;
  nama: string;
  role: UserRole;
  isActive: boolean;
  divisionId: number | null;
  divisionNama: string | null;
  allowGalleryUpload: boolean;
  allowLocationTracking: boolean;
  allowDirectReport: boolean;
  createdAt: Date | null;
};

/**
 * Kolom user yang aman dikembalikan ke client. `password_hash` tidak pernah
 * dipilih agar hash tidak bocor lewat response API.
 */
export const userSelection = {
  id: users.id,
  nomorKaryawan: users.nomorKaryawan,
  nama: users.nama,
  role: users.role,
  isActive: users.isActive,
  divisionId: users.divisionId,
  divisionNama: divisions.namaDivisi,
  allowGalleryUpload: users.allowGalleryUpload,
  allowLocationTracking: users.allowLocationTracking,
  allowDirectReport: users.allowDirectReport,
  createdAt: users.createdAt,
} as const;

export function toUserResponse(row: UserRow): UserResponse {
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
    createdAt: row.createdAt,
  };
}

export async function findManagedUserById(
  id: number,
): Promise<UserResponse | null> {
  const [row] = await db
    .select(userSelection)
    .from(users)
    .leftJoin(divisions, eq(users.divisionId, divisions.id))
    .where(eq(users.id, id))
    .limit(1);

  return row ? toUserResponse(row) : null;
}
