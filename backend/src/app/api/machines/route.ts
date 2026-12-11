import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { divisions, machines } from "@/db/schema";
import { requireAuth, requireRole } from "@/lib/auth";
import { ensureDivisionExists } from "@/lib/divisions";
import {
  apiError,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";
import {
  findMachineById,
  machineSelection,
  toMachineResponse,
} from "@/lib/machines";
import {
  isDuplicateEntryError,
  isForeignKeyError,
  parseIdParam,
} from "@/lib/route-utils";

const createMachineSchema = z.object({
  kodeMesin: z
    .string({ error: "Kode mesin wajib diisi." })
    .trim()
    .min(1, "Kode mesin wajib diisi.")
    .max(50, "Kode mesin maksimal 50 karakter."),
  namaMesin: z
    .string({ error: "Nama mesin wajib diisi." })
    .trim()
    .min(1, "Nama mesin wajib diisi.")
    .max(100, "Nama mesin maksimal 100 karakter."),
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
});

export const GET = apiRoute(async (request) => {
  await requireAuth(request);

  const divisionIdRaw = new URL(request.url).searchParams.get("divisionId");
  const divisionId =
    divisionIdRaw === null
      ? undefined
      : parseIdParam(divisionIdRaw, "Filter divisionId");

  const rows = await db
    .select(machineSelection)
    .from(machines)
    .leftJoin(divisions, eq(machines.divisionId, divisions.id))
    .where(
      divisionId === undefined
        ? undefined
        : eq(machines.divisionId, divisionId),
    )
    .orderBy(asc(machines.kodeMesin));

  return apiSuccess(rows.map(toMachineResponse));
});

export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const body = await readJson(request);
  const parsed = createMachineSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { kodeMesin, namaMesin, divisionId, merkTipe, status } = parsed.data;

  const [duplicate] = await db
    .select({ id: machines.id })
    .from(machines)
    .where(eq(machines.kodeMesin, kodeMesin))
    .limit(1);

  if (duplicate) {
    return apiError(
      409,
      "MACHINE_EXISTS",
      "Mesin dengan kode tersebut sudah ada.",
    );
  }

  await ensureDivisionExists(divisionId);

  try {
    const [inserted] = await db
      .insert(machines)
      .values({
        kodeMesin,
        namaMesin,
        divisionId: divisionId ?? null,
        merkTipe: merkTipe ?? null,
        status: status ?? "normal",
      })
      .$returningId();

    const created = await findMachineById(inserted.id);

    return apiSuccess(created, 201);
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
});

export const OPTIONS = preflight;
