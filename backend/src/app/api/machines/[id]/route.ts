import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { machines, workReports } from "@/db/schema";
import { requireRole } from "@/lib/auth";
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
import { findMachineById } from "@/lib/machines";
import {
  isDuplicateEntryError,
  isForeignKeyError,
  parseIdParam,
} from "@/lib/route-utils";

type RouteContext = {
  params: Promise<{ id: string }>;
};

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
    status: z
      .enum(["normal", "rusak", "maintenance"], {
        error: "Status mesin tidak valid.",
      })
      .optional(),
  })
  .refine(
    (data) =>
      data.kodeMesin !== undefined ||
      data.namaMesin !== undefined ||
      data.divisionId !== undefined ||
      data.merkTipe !== undefined ||
      data.status !== undefined,
    { message: "Minimal satu field harus diubah." },
  );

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

  const { kodeMesin, namaMesin, divisionId, merkTipe, status } = parsed.data;

  if (kodeMesin !== undefined) {
    const [duplicate] = await db
      .select({ id: machines.id })
      .from(machines)
      .where(
        and(eq(machines.kodeMesin, kodeMesin), ne(machines.id, id)),
      )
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

  const updates: Partial<typeof machines.$inferInsert> = {};

  if (kodeMesin !== undefined) updates.kodeMesin = kodeMesin;
  if (namaMesin !== undefined) updates.namaMesin = namaMesin;
  if (divisionId !== undefined) updates.divisionId = divisionId;
  if (merkTipe !== undefined) updates.merkTipe = merkTipe;
  if (status !== undefined) updates.status = status;

  try {
    await db
      .update(machines)
      .set(updates)
      .where(eq(machines.id, id));
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "MACHINE_EXISTS",
        "Mesin dengan kode tersebut sudah ada.",
      );
    }

    if (isForeignKeyError(error)) {
      return apiError(
        400,
        "INVALID_DIVISION",
        "Divisi yang dipilih tidak ditemukan.",
      );
    }

    throw error;
  }

  const updated = await findMachineById(id);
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
