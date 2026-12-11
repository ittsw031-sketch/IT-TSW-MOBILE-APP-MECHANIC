import { desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { divisions, users } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { apiRoute, apiSuccess, preflight } from "@/lib/http";

/**
 * Posisi terbaru karyawan untuk halaman Tracking Lokasi (Maps).
 * Hanya Admin yang boleh melihat posisi seluruh karyawan.
 */
export const GET = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const rows = await db
    .select({
      id: users.id,
      nomorKaryawan: users.nomorKaryawan,
      nama: users.nama,
      role: users.role,
      isActive: users.isActive,
      divisionId: users.divisionId,
      divisionNama: divisions.namaDivisi,
      allowLocationTracking: users.allowLocationTracking,
      latitude: users.lastLatitude,
      longitude: users.lastLongitude,
      lastLocationAt: users.lastLocationAt,
    })
    .from(users)
    .leftJoin(divisions, eq(users.divisionId, divisions.id))
    .where(isNotNull(users.lastLocationAt))
    .orderBy(desc(users.lastLocationAt));

  return apiSuccess(
    rows.map((row) => ({
      id: row.id,
      nomorKaryawan: row.nomorKaryawan,
      nama: row.nama,
      role: row.role,
      isActive: row.isActive,
      division:
        row.divisionId !== null && row.divisionNama !== null
          ? { id: row.divisionId, namaDivisi: row.divisionNama }
          : null,
      allowLocationTracking: row.allowLocationTracking,
      latitude: row.latitude,
      longitude: row.longitude,
      lastLocationAt: row.lastLocationAt,
    })),
  );
});

export const OPTIONS = preflight;
