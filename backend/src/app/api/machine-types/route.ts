import { asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { machineTypes, machines } from "@/db/schema";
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
  .string({ error: "Kode tipe harus berupa teks." })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,16}$/, "Kode tipe 1-16 karakter huruf/angka.");

const createSchema = z.object({
  namaType: z
    .string({ error: "Nama tipe wajib diisi." })
    .trim()
    .min(1, "Nama tipe wajib diisi.")
    .max(160, "Nama tipe maksimal 160 karakter."),
  kodeType: codeSchema.optional(),
});

export const GET = apiRoute(async (request) => {
  await requireAuth(request);

  const rows = await db
    .select({
      id: machineTypes.id,
      kodeType: machineTypes.kodeType,
      namaType: machineTypes.namaType,
      machineCount: count(machines.id),
      createdAt: machineTypes.createdAt,
      updatedAt: machineTypes.updatedAt,
    })
    .from(machineTypes)
    .leftJoin(machines, eq(machines.machineTypeId, machineTypes.id))
    .groupBy(
      machineTypes.id,
      machineTypes.kodeType,
      machineTypes.namaType,
      machineTypes.createdAt,
      machineTypes.updatedAt,
    )
    .orderBy(asc(machineTypes.namaType));

  return apiSuccess(rows);
});

export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const body = await readJson(request);
  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { namaType } = parsed.data;

  const existingRows = await db
    .select({ kodeType: machineTypes.kodeType })
    .from(machineTypes);
  const taken = new Set(existingRows.map((row) => row.kodeType));
  const kodeType = parsed.data.kodeType ?? buildUniqueCode(namaType, taken);

  try {
    const [inserted] = await db
      .insert(machineTypes)
      .values({ kodeType, namaType })
      .$returningId();

    const [created] = await db
      .select()
      .from(machineTypes)
      .where(eq(machineTypes.id, inserted.id))
      .limit(1);

    return apiSuccess({ ...created, machineCount: 0 }, 201);
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "MACHINE_TYPE_EXISTS",
        "Kode atau nama tipe mesin sudah dipakai.",
      );
    }

    throw error;
  }
});

export const OPTIONS = preflight;
