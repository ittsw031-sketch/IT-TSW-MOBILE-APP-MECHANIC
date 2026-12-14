import { and, asc, eq, like, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  divisions,
  machinePositions,
  machines,
  machineTypes,
} from "@/db/schema";
import { requireAuth, requireRole } from "@/lib/auth";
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
import {
  ensureMachinePositionExists,
  ensureMachineTypeExists,
} from "@/lib/machine-import";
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

const optionalId = z
  .number({ error: "ID tidak valid." })
  .int("ID tidak valid.")
  .positive("ID tidak valid.")
  .nullable()
  .optional();

const createMachineSchema = z.object({
  kodeMesin: z
    .string({ error: "Kode mesin harus berupa teks." })
    .trim()
    .min(1, "Kode mesin tidak boleh kosong.")
    .max(50, "Kode mesin maksimal 50 karakter.")
    .optional(),
  namaMesin: z
    .string({ error: "Nama mesin wajib diisi." })
    .trim()
    .min(1, "Nama mesin wajib diisi.")
    .max(100, "Nama mesin maksimal 100 karakter."),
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
});

function parseLimit(
  raw: string | null,
  allowZero = false,
): number | undefined {
  if (raw === null || raw.trim() === "") {
    return undefined;
  }

  if (!/^\d+$/.test(raw)) {
    return undefined;
  }

  return Math.min(Math.max(Number(raw), allowZero ? 0 : 1), 500);
}

export const GET = apiRoute(async (request) => {
  await requireAuth(request);

  const params = new URL(request.url).searchParams;
  const divisionIdRaw = params.get("divisionId");
  const typeIdRaw = params.get("machineTypeId");
  const positionIdRaw = params.get("positionId");
  const statusRaw = params.get("status");
  const searchRaw = params.get("search");
  const limit = parseLimit(params.get("limit"));
  const offset = parseLimit(params.get("offset"), true);

  const conditions: SQL[] = [];

  if (divisionIdRaw !== null && divisionIdRaw !== "") {
    conditions.push(
      eq(machines.divisionId, parseIdParam(divisionIdRaw, "Filter divisionId")),
    );
  }

  if (typeIdRaw !== null && typeIdRaw !== "") {
    conditions.push(
      eq(
        machines.machineTypeId,
        parseIdParam(typeIdRaw, "Filter machineTypeId"),
      ),
    );
  }

  if (positionIdRaw !== null && positionIdRaw !== "") {
    conditions.push(
      eq(machines.positionId, parseIdParam(positionIdRaw, "Filter positionId")),
    );
  }

  if (statusRaw === "normal" || statusRaw === "rusak" || statusRaw === "maintenance") {
    conditions.push(eq(machines.status, statusRaw));
  }

  const search = searchRaw?.trim();

  if (search) {
    const term = `%${search}%`;
    const searchCondition = or(
      like(machines.kodeMesin, term),
      like(machines.namaMesin, term),
      like(machines.barcodeCode, term),
      like(machineTypes.namaType, term),
      like(machinePositions.namaPosition, term),
    );

    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  let query = db
    .select(machineSelection)
    .from(machines)
    .leftJoin(divisions, eq(machines.divisionId, divisions.id))
    .leftJoin(machineTypes, eq(machines.machineTypeId, machineTypes.id))
    .leftJoin(
      machinePositions,
      eq(machines.positionId, machinePositions.id),
    )
    .$dynamic();

  if (conditions.length > 0) {
    query = query.where(and(...conditions));
  }

  query = query.orderBy(
    asc(machineTypes.namaType),
    asc(machinePositions.namaPosition),
    asc(machines.noMesin),
    asc(machines.kodeMesin),
  );

  if (limit !== undefined) {
    query = query.limit(limit);
  }

  if (offset !== undefined) {
    query = query.offset(offset);
  }

  const rows = await query;

  return apiSuccess(rows.map((row) => toMachineResponse(row, request)));
});

export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const body = await readJson(request);
  const parsed = createMachineSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const {
    namaMesin,
    divisionId,
    merkTipe,
    status,
    machineTypeId,
    positionId,
    noMesin,
  } = parsed.data;

  await ensureDivisionExists(divisionId);
  await ensureMachineTypeExists(machineTypeId);
  await ensureMachinePositionExists(positionId);

  let barcodeCode: string | null = null;
  let kodeMesin = parsed.data.kodeMesin;

  if (machineTypeId && positionId && noMesin) {
    const [type] = await db
      .select({ kodeType: machineTypes.kodeType })
      .from(machineTypes)
      .where(eq(machineTypes.id, machineTypeId))
      .limit(1);
    const [position] = await db
      .select({ kodePosition: machinePositions.kodePosition })
      .from(machinePositions)
      .where(eq(machinePositions.id, positionId))
      .limit(1);

    if (!type || !position) {
      return apiError(
        400,
        "INVALID_MACHINE_REFERENCE",
        "Tipe atau posisi mesin tidak ditemukan.",
      );
    }

    barcodeCode = formatBarcodeCode(
      type.kodeType,
      position.kodePosition,
      noMesin,
    );
    kodeMesin = kodeMesin ?? barcodeCode;
  }

  if (!kodeMesin) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "Kode mesin wajib diisi atau lengkapi tipe, posisi, dan nomor unit.",
      [{ field: "kodeMesin", message: "Kode mesin wajib diisi." }],
    );
  }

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

  try {
    const [inserted] = await db
      .insert(machines)
      .values({
        kodeMesin,
        namaMesin,
        divisionId: divisionId ?? null,
        merkTipe: merkTipe ?? null,
        status: status ?? "normal",
        machineTypeId: machineTypeId ?? null,
        positionId: positionId ?? null,
        noMesin: noMesin ?? null,
        barcodeCode,
      })
      .$returningId();

    const created = await findMachineById(inserted.id, request);

    return apiSuccess(created, 201);
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "MACHINE_EXISTS",
        "Mesin dengan kode, tipe, posisi, dan nomor unit tersebut sudah ada.",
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
});

export const OPTIONS = preflight;
