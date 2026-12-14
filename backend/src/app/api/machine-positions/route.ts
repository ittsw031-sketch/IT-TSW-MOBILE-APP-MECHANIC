import { asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { machinePositions, machines } from "@/db/schema";
import { requireAuth, requireRole } from "@/lib/auth";
import { buildUniqueCode } from "@/lib/barcode";
import {
  apiError,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";
import { isDuplicateEntryError } from "@/lib/route-utils";

const codeSchema = z
  .string({ error: "Kode posisi harus berupa teks." })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,16}$/, "Kode posisi 1-16 karakter huruf/angka.");

const createSchema = z.object({
  namaPosition: z
    .string({ error: "Nama posisi wajib diisi." })
    .trim()
    .min(1, "Nama posisi wajib diisi.")
    .max(120, "Nama posisi maksimal 120 karakter."),
  kodePosition: codeSchema.optional(),
});

export const GET = apiRoute(async (request) => {
  await requireAuth(request);

  const rows = await db
    .select({
      id: machinePositions.id,
      kodePosition: machinePositions.kodePosition,
      namaPosition: machinePositions.namaPosition,
      machineCount: count(machines.id),
      createdAt: machinePositions.createdAt,
      updatedAt: machinePositions.updatedAt,
    })
    .from(machinePositions)
    .leftJoin(machines, eq(machines.positionId, machinePositions.id))
    .groupBy(
      machinePositions.id,
      machinePositions.kodePosition,
      machinePositions.namaPosition,
      machinePositions.createdAt,
      machinePositions.updatedAt,
    )
    .orderBy(asc(machinePositions.namaPosition));

  return apiSuccess(rows);
});

export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const body = await readJson(request);
  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { namaPosition } = parsed.data;

  const existingRows = await db
    .select({ kodePosition: machinePositions.kodePosition })
    .from(machinePositions);
  const taken = new Set(existingRows.map((row) => row.kodePosition));
  const kodePosition =
    parsed.data.kodePosition ?? buildUniqueCode(namaPosition, taken);

  try {
    const [inserted] = await db
      .insert(machinePositions)
      .values({ kodePosition, namaPosition })
      .$returningId();

    const [created] = await db
      .select()
      .from(machinePositions)
      .where(eq(machinePositions.id, inserted.id))
      .limit(1);

    return apiSuccess({ ...created, machineCount: 0 }, 201);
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
});

export const OPTIONS = preflight;
