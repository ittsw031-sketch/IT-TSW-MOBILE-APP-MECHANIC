import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { machinePositions, machines, machineTypes, workReports } from "@/db/schema";
import { requireAuth, requireRole } from "@/lib/auth";
import { formatBarcodeCode } from "@/lib/barcode";
import { ensureDivisionExists } from "@/lib/divisions";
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
  ensureMachinePositionExists,
  ensureMachineTypeExists,
} from "@/lib/machine-import";
import { findMachineById } from "@/lib/machines";
import {
  isDuplicateEntryError,
  isForeignKeyError,
  parseIdParam,
} from "@/lib/route-utils";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const optionalId = z
  .number({ error: "ID tidak valid." })
  .int("ID tidak valid.")
  .positive("ID tidak valid.")
  .nullable()
  .optional();

const updateMachineSchema = z
  .object({
    kodeMesin: z
      .string({ error: "Kode mesin harus berupa teks." })
      .trim()
      .min(1, "Kode mesin tidak boleh kosong.")
      .max(50, "Kode mesin maksimal 50 karakter.")
      .optional(),
    namaMesin: z
      .string({ error: "Nama mesin harus berupa teks." })
      .trim()
      .min(1, "Nama mesin tidak boleh kosong.")
      .max(100, "Nama mesin maksimal 100 karakter.")
      .optional(),
    divisionId: optionalId,
    merkTipe: z
      .string({ error: "Merk/tipe harus berupa teks." })
      .trim()
      .max(100, "Merk/tipe maksimal 100 karakter.")
      .nullable()
      .optional(),
    status: z
      .enum(["normal", "rusak", "maintenance"], {
        error: "Status mesin tidak valid.",
      })
      .optional(),
    machineTypeId: optionalId,
    positionId: optionalId,
    noMesin: z
      .number({ error: "Nomor mesin tidak valid." })
      .int("Nomor mesin tidak valid.")
      .positive("Nomor mesin tidak valid.")
      .max(100000, "Nomor mesin terlalu besar.")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.kodeMesin !== undefined ||
      data.namaMesin !== undefined ||
      data.divisionId !== undefined ||
      data.merkTipe !== undefined ||
      data.status !== undefined ||
      data.machineTypeId !== undefined ||
      data.positionId !== undefined ||
      data.noMesin !== undefined,
    { message: "Minimal satu field harus diubah." },
  );

export const GET = apiRoute<RouteContext>(async (request, context) => {
  await requireAuth(request);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID mesin");
  const machine = await findMachineById(id, request);

  if (!machine) {
    return apiError(404, "MACHINE_NOT_FOUND", "Mesin tidak ditemukan.");
  }

  return apiSuccess(machine);
});

export const PUT = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID mesin");

  const existing = await findMachineById(id);

  if (!existing) {
    return apiError(404, "MACHINE_NOT_FOUND", "Mesin tidak ditemukan.");
  }

  const body = await readJson(request);
  const parsed = updateMachineSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const {
    kodeMesin,
    namaMesin,
    divisionId,
    merkTipe,
    status,
    noMesin,
  } = parsed.data;

  if (kodeMesin !== undefined) {
    const [duplicate] = await db
      .select({ id: machines.id })
      .from(machines)
      .where(and(eq(machines.kodeMesin, kodeMesin), ne(machines.id, id)))
      .limit(1);

    if (duplicate) {
      return apiError(
        409,
        "MACHINE_EXISTS",
        "Mesin dengan kode tersebut sudah ada.",
      );
    }
  }

  await ensureDivisionExists(divisionId);
  await ensureMachineTypeExists(parsed.data.machineTypeId);
  await ensureMachinePositionExists(parsed.data.positionId);

  const finalTypeId =
    parsed.data.machineTypeId !== undefined
      ? parsed.data.machineTypeId
      : existing.machineTypeId;
  const finalPositionId =
    parsed.data.positionId !== undefined
      ? parsed.data.positionId
      : existing.positionId;
  const finalNoMesin =
    noMesin !== undefined ? noMesin : existing.noMesin;

  const updates: Partial<typeof machines.$inferInsert> = {};

  if (kodeMesin !== undefined) updates.kodeMesin = kodeMesin;
  if (namaMesin !== undefined) updates.namaMesin = namaMesin;
  if (divisionId !== undefined) updates.divisionId = divisionId;
  if (merkTipe !== undefined) updates.merkTipe = merkTipe;
  if (status !== undefined) updates.status = status;
  if (parsed.data.machineTypeId !== undefined) {
    updates.machineTypeId = parsed.data.machineTypeId;
  }
  if (parsed.data.positionId !== undefined) {
    updates.positionId = parsed.data.positionId;
  }
  if (noMesin !== undefined) updates.noMesin = noMesin;

  if (finalTypeId && finalPositionId && finalNoMesin) {
    const [type] = await db
      .select({ kodeType: machineTypes.kodeType })
      .from(machineTypes)
      .where(eq(machineTypes.id, finalTypeId))
      .limit(1);
    const [position] = await db
      .select({ kodePosition: machinePositions.kodePosition })
      .from(machinePositions)
      .where(eq(machinePositions.id, finalPositionId))
      .limit(1);

    if (!type || !position) {
      return apiError(
        400,
        "INVALID_MACHINE_REFERENCE",
        "Tipe atau posisi mesin tidak ditemukan.",
      );
    }

    const [duplicateUnit] = await db
      .select({ id: machines.id })
      .from(machines)
      .where(
        and(
          eq(machines.machineTypeId, finalTypeId),
          eq(machines.positionId, finalPositionId),
          eq(machines.noMesin, finalNoMesin),
          ne(machines.id, id),
        ),
      )
      .limit(1);

    if (duplicateUnit) {
      return apiError(
        409,
        "MACHINE_UNIT_EXISTS",
        "Nomor unit tersebut sudah dipakai pada tipe dan posisi yang sama.",
      );
    }

    updates.barcodeCode = formatBarcodeCode(
      type.kodeType,
      position.kodePosition,
      finalNoMesin,
    );
  } else if (
    parsed.data.machineTypeId !== undefined ||
    parsed.data.positionId !== undefined ||
    noMesin !== undefined
  ) {
    updates.barcodeCode = null;
  }

  try {
    await db.update(machines).set(updates).where(eq(machines.id, id));
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "MACHINE_EXISTS",
        "Kode mesin atau kombinasi tipe, posisi, dan nomor unit sudah ada.",
      );
    }

    if (isForeignKeyError(error)) {
      return apiError(
        400,
        "INVALID_MACHINE_REFERENCE",
        "Divisi, tipe, atau posisi yang dipilih tidak ditemukan.",
      );
    }

    throw error;
  }

  const updated = await findMachineById(id, request);
  return apiSuccess(updated);
});

export const DELETE = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID mesin");

  const existing = await findMachineById(id);

  if (!existing) {
    return apiError(404, "MACHINE_NOT_FOUND", "Mesin tidak ditemukan.");
  }

  const [{ value: reportCount }] = await db
    .select({ value: count() })
    .from(workReports)
    .where(eq(workReports.machineId, id));

  if (reportCount > 0) {
    return apiError(
      409,
      "MACHINE_IN_USE",
      "Mesin tidak dapat dihapus karena sudah dipakai pada laporan kerja.",
      { reports: reportCount },
    );
  }

  try {
    await db.delete(machines).where(eq(machines.id, id));
  } catch (error) {
    if (isForeignKeyError(error)) {
      return apiError(
        409,
        "MACHINE_IN_USE",
        "Mesin tidak dapat dihapus karena sudah dipakai pada laporan kerja.",
      );
    }

    throw error;
  }

  return apiNoContent();
});

export const OPTIONS = preflight;
