import type { UserRole } from "./auth";

/** Posisi terakhir karyawan dari `GET /api/location/tracking`. */
export type TrackedUser = {
  id: number;
  nomorKaryawan: string;
  nama: string;
  role: UserRole;
  isActive: boolean;
  division: { id: number; namaDivisi: string } | null;
  allowLocationTracking: boolean;
  latitude: string | null;
  longitude: string | null;
  lastLocationAt: string | null;
};
