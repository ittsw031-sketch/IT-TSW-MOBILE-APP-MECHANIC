import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { machinePositions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import {
  apiError,
  apiNoContent,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";
import {
  isDuplicateEntryError,
  isForeignKeyError,
  parseIdParam,
} from "@/lib/route-utils";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const updateSchema = z
  .object({
    namaPosition: z
      .string({ error: "Nama posisi harus berupa teks." })
      .trim()
      .min(1, "Nama posisi tidak boleh kosong.")
      .max(120, "Nama posisi maksimal 120 karakter.")
      .optional(),
    kodePosition: z
      .string({ error: "Kode posisi harus berupa teks." })
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{1,16}$/, "Kode posisi 1-16 karakter huruf/angka.")
      .optional(),
  })
  .refine(
    (data) => data.namaPosition !== undefined || data.kodePosition !== undefined,
    { message: "Minimal satu field harus diubah." },
  );

export const PUT = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID posisi mesin");

  const [existing] = await db
    .select({ id: machinePositions.id })
    .from(machinePositions)
    .where(eq(machinePositions.id, id))
    .limit(1);

  if (!existing) {
    return apiError(
      404,
      "MACHINE_POSITION_NOT_FOUND",
      "Posisi mesin tidak ditemukan.",
    );
  }

  const body = await readJson(request);
  const parsed = updateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  if (parsed.data.kodePosition !== undefined) {
    const [duplicate] = await db
      .select({ id: machinePositions.id })
      .from(machinePositions)
      .where(
        and(
          eq(machinePositions.kodePosition, parsed.data.kodePosition),
          ne(machinePositions.id, id),
        ),
      )
      .limit(1);

    if (duplicate) {
      return apiError(
        409,
        "MACHINE_POSITION_EXISTS",
        "Kode posisi tersebut sudah dipakai.",
      );
    }
  }

  try {
    await db
      .update(machinePositions)
      .set(parsed.data)
      .where(eq(machinePositions.id, id));
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "MACHINE_POSITION_EXISTS",
        "Kode atau nama posisi mesin sudah dipakai.",
      );
    }

    throw error;
  }

  const [updated] = await db
    .select()
    .from(machinePositions)
    .where(eq(machinePositions.id, id))
    .limit(1);

  return apiSuccess(updated);
});

export const DELETE = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID posisi mesin");

  try {
    await db.delete(machinePositions).where(eq(machinePositions.id, id));
  } catch (error) {
    if (isForeignKeyError(error)) {
      return apiError(
        409,
        "MACHINE_POSITION_IN_USE",
        "Posisi mesin masih dipakai oleh data mesin.",
      );
    }

    throw error;
  }

  return apiNoContent();
});

export const OPTIONS = preflight;
