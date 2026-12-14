import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { machinePositions, machines, machineTypes } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { formatBarcodeCode } from "@/lib/barcode";
import { ensureDivisionExists } from "@/lib/divisions";
import {
  apiError,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";
import { isDuplicateEntryError } from "@/lib/route-utils";

const MAX_RANGE = 1000;

const bulkSchema = z
  .object({
    machineTypeId: z
      .number({ error: "Tipe mesin wajib dipilih." })
      .int("Tipe mesin tidak valid.")
      .positive("Tipe mesin tidak valid."),
    positionId: z
      .number({ error: "Posisi mesin wajib dipilih." })
      .int("Posisi mesin tidak valid.")
      .positive("Posisi mesin tidak valid."),
    from: z
      .number({ error: "Nomor awal tidak valid." })
      .int("Nomor awal tidak valid.")
      .min(1, "Nomor awal minimal 1.")
      .max(100000, "Nomor awal terlalu besar."),
    to: z
      .number({ error: "Nomor akhir tidak valid." })
      .int("Nomor akhir tidak valid.")
      .min(1, "Nomor akhir minimal 1.")
      .max(100000, "Nomor akhir terlalu besar."),
    divisionId: z
      .number({ error: "Divisi tidak valid." })
      .int("Divisi tidak valid.")
      .positive("Divisi tidak valid.")
      .nullable()
      .optional(),
    merkTipe: z
      .string({ error: "Merk/tipe harus berupa teks." })
      .trim()
      .max(100, "Merk/tipe maksimal 100 karakter.")
      .nullable()
      .optional(),
  })
  .refine((data) => data.to >= data.from, {
    message: "Nomor akhir harus lebih besar atau sama dengan nomor awal.",
    path: ["to"],
  })
  .refine((data) => data.to - data.from + 1 <= MAX_RANGE, {
    message: `Maksimal ${MAX_RANGE} unit per sekali tambah.`,
    path: ["to"],
  });

/**
 * Menambah unit mesin dalam rentang nomor, mis. 1-512. Nomor yang sudah ada
 * dilewati sehingga aman diulang.
 */
export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const body = await readJson(request);
  const parsed = bulkSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { machineTypeId, positionId, from, to, divisionId, merkTipe } =
    parsed.data;

  await ensureDivisionExists(divisionId);

  const [type] = await db
    .select({
      id: machineTypes.id,
      kodeType: machineTypes.kodeType,
      namaType: machineTypes.namaType,
    })
    .from(machineTypes)
    .where(eq(machineTypes.id, machineTypeId))
    .limit(1);

  if (!type) {
    return apiError(
      400,
      "INVALID_MACHINE_TYPE",
      "Tipe mesin yang dipilih tidak ditemukan.",
    );
  }

  const [position] = await db
    .select({
      id: machinePositions.id,
      kodePosition: machinePositions.kodePosition,
    })
    .from(machinePositions)
    .where(eq(machinePositions.id, positionId))
    .limit(1);

  if (!position) {
    return apiError(
      400,
      "INVALID_MACHINE_POSITION",
      "Posisi mesin yang dipilih tidak ditemukan.",
    );
  }

  const existingRows = await db
    .select({ noMesin: machines.noMesin })
    .from(machines)
    .where(
      and(
        eq(machines.machineTypeId, machineTypeId),
        eq(machines.positionId, positionId),
        inArray(
          machines.noMesin,
          Array.from({ length: to - from + 1 }, (_, index) => from + index),
        ),
      ),
    );

  const used = new Set(
    existingRows
      .map((row) => row.noMesin)
      .filter((value): value is number => value !== null),
  );

  const values: (typeof machines.$inferInsert)[] = [];

  for (let noMesin = from; noMesin <= to; noMesin += 1) {
    if (used.has(noMesin)) {
      continue;
    }

    const barcodeCode = formatBarcodeCode(
      type.kodeType,
      position.kodePosition,
      noMesin,
    );

    values.push({
      kodeMesin: barcodeCode,
      namaMesin: type.namaType.slice(0, 100),
      divisionId: divisionId ?? null,
      merkTipe: merkTipe ?? null,
      machineTypeId,
      positionId,
      noMesin,
      barcodeCode,
      status: "normal",
    });
  }

  try {
    for (let index = 0; index < values.length; index += 200) {
      await db.insert(machines).values(values.slice(index, index + 200));
    }
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "MACHINE_UNIT_EXISTS",
        "Sebagian nomor unit sudah dipakai. Muat ulang data lalu coba lagi.",
      );
    }

    throw error;
  }

  return apiSuccess(
    {
      createdCount: values.length,
      skippedCount: to - from + 1 - values.length,
      barcodePrefix: `${type.kodeType}-${position.kodePosition}`,
    },
    201,
  );
});

export const OPTIONS = preflight;
