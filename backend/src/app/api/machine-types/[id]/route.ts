import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { machinePositions, machines, machineTypes } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { formatBarcodeCode } from "@/lib/barcode";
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
    namaType: z
      .string({ error: "Nama tipe harus berupa teks." })
      .trim()
      .min(1, "Nama tipe tidak boleh kosong.")
      .max(160, "Nama tipe maksimal 160 karakter.")
      .optional(),
    kodeType: z
      .string({ error: "Kode tipe harus berupa teks." })
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{1,16}$/, "Kode tipe 1-16 karakter huruf/angka.")
      .optional(),
  })
  .refine((data) => data.namaType !== undefined || data.kodeType !== undefined, {
    message: "Minimal satu field harus diubah.",
  });

export const PUT = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID tipe mesin");

  const [existing] = await db
    .select({
      id: machineTypes.id,
      kodeType: machineTypes.kodeType,
    })
    .from(machineTypes)
    .where(eq(machineTypes.id, id))
    .limit(1);

  if (!existing) {
    return apiError(
      404,
      "MACHINE_TYPE_NOT_FOUND",
      "Tipe mesin tidak ditemukan.",
    );
  }

  const body = await readJson(request);
  const parsed = updateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { namaType, kodeType } = parsed.data;

  if (kodeType !== undefined) {
    const [duplicate] = await db
      .select({ id: machineTypes.id })
      .from(machineTypes)
      .where(and(eq(machineTypes.kodeType, kodeType), ne(machineTypes.id, id)))
      .limit(1);

    if (duplicate) {
      return apiError(
        409,
        "MACHINE_TYPE_EXISTS",
        "Kode tipe tersebut sudah dipakai.",
      );
    }
  }

  try {
    await db.transaction(async (tx) => {
      if (kodeType !== undefined && kodeType !== existing.kodeType) {
        // Kode QR bersifat statis, jadi seluruh barcode mesin tipe ini harus
        // dibuat ulang agar tetap konsisten dengan master.
        const rows = await tx
          .select({
            id: machines.id,
            noMesin: machines.noMesin,
            kodePosition: machinePositions.kodePosition,
          })
          .from(machines)
          .leftJoin(
            machinePositions,
            eq(machines.positionId, machinePositions.id),
          )
          .where(eq(machines.machineTypeId, id));

        for (const row of rows) {
          if (row.noMesin === null || !row.kodePosition) {
            continue;
          }

          const barcodeCode = formatBarcodeCode(
            kodeType,
            row.kodePosition,
            row.noMesin,
          );

          await tx
            .update(machines)
            .set({ barcodeCode, kodeMesin: barcodeCode })
            .where(eq(machines.id, row.id));
        }
      }

      await tx
        .update(machineTypes)
        .set({ namaType, kodeType })
        .where(eq(machineTypes.id, id));
    });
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

  const [updated] = await db
    .select()
    .from(machineTypes)
    .where(eq(machineTypes.id, id))
    .limit(1);

  return apiSuccess(updated);
});

export const DELETE = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID tipe mesin");

  try {
    await db.delete(machineTypes).where(eq(machineTypes.id, id));
  } catch (error) {
    if (isForeignKeyError(error)) {
      return apiError(
        409,
        "MACHINE_TYPE_IN_USE",
        "Tipe mesin masih dipakai oleh data mesin.",
      );
    }

    throw error;
  }

  return apiNoContent();
});

export const OPTIONS = preflight;
