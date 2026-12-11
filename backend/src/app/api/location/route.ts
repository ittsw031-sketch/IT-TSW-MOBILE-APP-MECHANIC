import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import {
  ApiError,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";

const locationSchema = z.object({
  latitude: z.coerce
    .number({ error: "Latitude tidak valid." })
    .refine((value) => Number.isFinite(value), "Latitude tidak valid.")
    .refine(
      (value) => value >= -90 && value <= 90,
      "Latitude harus di antara -90 dan 90.",
    ),
  longitude: z.coerce
    .number({ error: "Longitude tidak valid." })
    .refine((value) => Number.isFinite(value), "Longitude tidak valid.")
    .refine(
      (value) => value >= -180 && value <= 180,
      "Longitude harus di antara -180 dan 180.",
    ),
});

/**
 * Menerima posisi real-time dari mekanik yang diizinkan Admin.
 * Waktu pembaruan selalu memakai jam server, bukan kiriman client.
 */
export const POST = apiRoute(async (request) => {
  const user = await requireAuth(request);

  if (!user.allowLocationTracking) {
    throw new ApiError(
      403,
      "LOCATION_NOT_ALLOWED",
      "Pelacakan lokasi tidak diizinkan untuk akun Anda.",
    );
  }

  const body = await readJson(request);
  const parsed = locationSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { latitude, longitude } = parsed.data;
  const lastLocationAt = new Date();
  const latitudeText = latitude.toFixed(6);
  const longitudeText = longitude.toFixed(6);

  await db
    .update(users)
    .set({
      lastLatitude: latitudeText,
      lastLongitude: longitudeText,
      lastLocationAt,
    })
    .where(eq(users.id, user.id));

  return apiSuccess({
    userId: user.id,
    latitude: latitudeText,
    longitude: longitudeText,
    lastLocationAt,
    allowLocationTracking: true,
  });
});

export const OPTIONS = preflight;
