import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { divisions, machines, users } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { findDivisionById } from "@/lib/divisions";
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

const updateDivisionSchema = z
  .object({
    namaDivisi: z
      .string({ error: "Nama divisi harus berupa teks." })
      .trim()
      .min(1, "Nama divisi tidak boleh kosong.")
      .max(100, "Nama divisi maksimal 100 karakter.")
      .optional(),
    keterangan: z
      .string({ error: "Keterangan harus berupa teks." })
      .trim()
      .max(5000, "Keterangan maksimal 5000 karakter.")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.namaDivisi !== undefined || data.keterangan !== undefined,
    { message: "Minimal satu field harus diubah." },
  );

export const PUT = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID divisi");

  const existing = await findDivisionById(id);

  if (!existing) {
    return apiError(404, "DIVISION_NOT_FOUND", "Divisi tidak ditemukan.");
  }

  const body = await readJson(request);
  const parsed = updateDivisionSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { namaDivisi, keterangan } = parsed.data;

  if (namaDivisi !== undefined) {
    const [duplicate] = await db
      .select({ id: divisions.id })
      .from(divisions)
      .where(
        and(
          eq(divisions.namaDivisi, namaDivisi),
          ne(divisions.id, id),
        ),
      )
      .limit(1);

    if (duplicate) {
      return apiError(
        409,
        "DIVISION_EXISTS",
        "Divisi dengan nama tersebut sudah ada.",
      );
    }
  }

  try {
    await db
      .update(divisions)
      .set({
        ...(namaDivisi !== undefined ? { namaDivisi } : {}),
        ...(keterangan !== undefined ? { keterangan } : {}),
      })
      .where(eq(divisions.id, id));
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "DIVISION_EXISTS",
        "Divisi dengan nama tersebut sudah ada.",
      );
    }

    throw error;
  }

  const updated = await findDivisionById(id);
  return apiSuccess(updated);
});

export const DELETE = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID divisi");

  const existing = await findDivisionById(id);

  if (!existing) {
    return apiError(404, "DIVISION_NOT_FOUND", "Divisi tidak ditemukan.");
  }

  const [{ value: userCount }] = await db
    .select({ value: count() })
    .from(users)
    .where(eq(users.divisionId, id));

  const [{ value: machineCount }] = await db
    .select({ value: count() })
    .from(machines)
    .where(eq(machines.divisionId, id));

  if (userCount > 0 || machineCount > 0) {
    return apiError(
      409,
      "DIVISION_IN_USE",
      "Divisi tidak dapat dihapus karena masih digunakan oleh karyawan atau mesin.",
      { users: userCount, machines: machineCount },
    );
  }

  try {
    await db.delete(divisions).where(eq(divisions.id, id));
  } catch (error) {
    if (isForeignKeyError(error)) {
      return apiError(
        409,
        "DIVISION_IN_USE",
        "Divisi tidak dapat dihapus karena masih digunakan.",
      );
    }

    throw error;
  }

  return apiNoContent();
});

export const OPTIONS = preflight;
