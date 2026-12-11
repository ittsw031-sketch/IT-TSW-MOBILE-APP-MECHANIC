import { apiRequest } from "./client";
import type { TrackedUser } from "@/types/location";

export type LocationUpdate = {
  userId: number;
  latitude: string;
  longitude: string;
  lastLocationAt: string;
  allowLocationTracking: boolean;
};

/** Posisi terakhir karyawan; khusus admin. */
export function fetchLocationTracking(token: string): Promise<TrackedUser[]> {
  return apiRequest<TrackedUser[]>("/api/location/tracking", {
    token,
    timeoutMs: 20000,
  });
}

/** Perbarui posisi terakhir mekanik; hanya bila izin tracking aktif. */
export function updateMyLocation(
  token: string,
  coordinate: { latitude: number; longitude: number },
): Promise<LocationUpdate> {
  return apiRequest<LocationUpdate>("/api/location", {
    method: "POST",
    body: coordinate,
    token,
    timeoutMs: 15000,
  });
}
