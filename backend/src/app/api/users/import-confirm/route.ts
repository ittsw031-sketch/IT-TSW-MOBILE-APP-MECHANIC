import bcrypt from "bcryptjs";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { divisions, users } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import {
  apiError,
  apiRoute,
  apiSuccess,
  preflight,
} from "@/lib/http";
import { isDuplicateEntryError } from "@/lib/route-utils";
import {
  parseUserImport,
  readExcelFile,
  readFormData,
  readSelectedRowNumbers,
} from "@/lib/user-import";
import { toUserResponse, userSelection } from "@/lib/users";

export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const form = await readFormData(request);
  const file = await readExcelFile(form);
  const selectedRowNumbers = readSelectedRowNumbers(form.get("rowNumbers"));
  const parsed = await parseUserImport(file.buffer);

  const rowByNumber = new Map(
    parsed.rows.map((row) => [row.rowNumber, row]),
  );

  const missing = selectedRowNumbers.filter(
    (rowNumber) => !rowByNumber.has(rowNumber),
  );

  if (missing.length > 0) {
    return apiError(
      400,
      "INVALID_ROW_SELECTION",
      "Beberapa baris yang dipilih tidak ditemukan di file Excel.",
      { rowNumbers: missing },
    );
  }

  const selectedRows = selectedRowNumbers.map(
    (rowNumber) => rowByNumber.get(rowNumber)!,
  );

  const invalidRows = selectedRows.filter((row) => row.status === "invalid");

  if (invalidRows.length > 0) {
    return apiError(
      400,
      "IMPORT_VALIDATION_ERROR",
      "Beberapa baris yang dipilih tidak valid dan tidak dapat diimpor.",
      invalidRows.map((row) => ({
        rowNumber: row.rowNumber,
        nomorKaryawan: row.nomorKaryawan,
        errors: row.errors,
      })),
    );
  }

  const duplicateRows = selectedRows.filter(
    (row) => row.status === "duplicate",
  );

  if (duplicateRows.length > 0) {
    return apiError(
      409,
      "USER_EXISTS",
      "Beberapa nomor karyawan pada baris yang dipilih sudah terdaftar atau duplikat.",
      duplicateRows.map((row) => ({
        rowNumber: row.rowNumber,
        nomorKaryawan: row.nomorKaryawan,
        errors: row.errors,
      })),
    );
  }

  const prepared = await Promise.all(
    selectedRows.map(async (row) => ({
      ...row,
      passwordHash: await bcrypt.hash(
        row.password ?? row.nomorKaryawan,
        10,
      ),
    })),
  );

  let createdIds: number[];

  try {
    createdIds = await db.transaction(async (tx) => {
      const ids: number[] = [];

      for (const row of prepared) {
        const [inserted] = await tx
          .insert(users)
          .values({
            nomorKaryawan: row.nomorKaryawan,
            nama: row.nama,
            passwordHash: row.passwordHash,
            role: row.roleValue ?? "mekanik",
            divisionId: row.divisionId,
            allowGalleryUpload: false,
            allowLocationTracking: true,
            isActive: true,
          })
          .$returningId();

        ids.push(inserted.id);
      }

      return ids;
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "USER_EXISTS",
        "Nomor karyawan sudah terdaftar. Muat ulang preview lalu pilih kembali.",
        { nomorKaryawan: selectedRows.map((row) => row.nomorKaryawan) },
      );
    }

    throw error;
  }

  const createdRows = await db
    .select(userSelection)
    .from(users)
    .leftJoin(divisions, eq(users.divisionId, divisions.id))
    .where(inArray(users.id, createdIds))
    .orderBy(asc(users.nomorKaryawan));

  return apiSuccess(
    {
      importedCount: createdRows.length,
      users: createdRows.map(toUserResponse),
    },
    201,
  );
});

export const OPTIONS = preflight;
