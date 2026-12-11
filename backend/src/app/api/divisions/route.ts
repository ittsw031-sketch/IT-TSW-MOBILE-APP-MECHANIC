import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { divisions } from "@/db/schema";
import { requireAuth, requireRole } from "@/lib/auth";
import { findDivisionById } from "@/lib/divisions";
import {
  apiError,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";
import { isDuplicateEntryError } from "@/lib/route-utils";

const createDivisionSchema = z.object({
  namaDivisi: z
    .string({ error: "Nama divisi wajib diisi." })
    .trim()
    .min(1, "Nama divisi wajib diisi.")
    .max(100, "Nama divisi maksimal 100 karakter."),
  keterangan: z
    .string({ error: "Keterangan harus berupa teks." })
    .trim()
    .max(5000, "Keterangan maksimal 5000 karakter.")
    .nullable()
    .optional(),
});

export const GET = apiRoute(async (request) => {
  await requireAuth(request);

  const rows = await db
    .select()
    .from(divisions)
    .orderBy(asc(divisions.namaDivisi));

  return apiSuccess(rows);
});

export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const body = await readJson(request);
  const parsed = createDivisionSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { namaDivisi, keterangan } = parsed.data;

  const [duplicate] = await db
    .select({ id: divisions.id })
    .from(divisions)
    .where(eq(divisions.namaDivisi, namaDivisi))
    .limit(1);

  if (duplicate) {
    return apiError(
      409,
      "DIVISION_EXISTS",
      "Divisi dengan nama tersebut sudah ada.",
    );
  }

  try {
    const [inserted] = await db
      .insert(divisions)
      .values({
        namaDivisi,
        keterangan: keterangan ?? null,
      })
      .$returningId();

    const created = await findDivisionById(inserted.id);

    return apiSuccess(created, 201);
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
});

export const OPTIONS = preflight;
