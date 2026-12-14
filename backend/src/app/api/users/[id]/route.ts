import bcrypt from "bcryptjs";
import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users, workReports } from "@/db/schema";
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
import {
  isDuplicateEntryError,
  isForeignKeyError,
  parseIdParam,
} from "@/lib/route-utils";
import { findManagedUserById } from "@/lib/users";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const updateUserSchema = z
  .object({
    nomorKaryawan: z
      .string({ error: "Nomor karyawan harus berupa teks." })
      .trim()
      .min(1, "Nomor karyawan tidak boleh kosong.")
      .max(50, "Nomor karyawan maksimal 50 karakter.")
      .optional(),
    nama: z
      .string({ error: "Nama harus berupa teks." })
      .trim()
      .min(1, "Nama tidak boleh kosong.")
      .max(100, "Nama maksimal 100 karakter.")
      .optional(),
    password: z
      .string({ error: "Password harus berupa teks." })
      .min(6, "Password minimal 6 karakter.")
      .max(200, "Password maksimal 200 karakter.")
      .optional(),
    role: z
      .enum(["admin", "mekanik"], { error: "Role tidak valid." })
      .optional(),
    divisionId: z
      .number({ error: "Divisi tidak valid." })
      .int("Divisi tidak valid.")
      .positive("Divisi tidak valid.")
      .nullable()
      .optional(),
    allowGalleryUpload: z
      .boolean({ error: "Izin galeri harus berupa boolean." })
      .optional(),
    allowLocationTracking: z
      .boolean({ error: "Izin lokasi harus berupa boolean." })
      .optional(),
    allowDirectReport: z
      .boolean({ error: "Izin laporan langsung harus berupa boolean." })
      .optional(),
    isActive: z
      .boolean({ error: "Status akun harus berupa boolean." })
      .optional(),
  })
  .refine(
    (data) =>
      data.nomorKaryawan !== undefined ||
      data.nama !== undefined ||
      data.password !== undefined ||
      data.role !== undefined ||
      data.divisionId !== undefined ||
      data.allowGalleryUpload !== undefined ||
      data.allowLocationTracking !== undefined ||
      data.allowDirectReport !== undefined ||
      data.isActive !== undefined,
    { message: "Minimal satu field harus diubah." },
  );

export const PUT = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID karyawan");

  const existing = await findManagedUserById(id);

  if (!existing) {
    return apiError(404, "USER_NOT_FOUND", "Karyawan tidak ditemukan.");
  }

  const body = await readJson(request);
  const parsed = updateUserSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const {
    nomorKaryawan,
    nama,
    password,
    role,
    divisionId,
    allowGalleryUpload,
    allowLocationTracking,
    allowDirectReport,
    isActive,
  } = parsed.data;

  if (nomorKaryawan !== undefined) {
    const [duplicate] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.nomorKaryawan, nomorKaryawan),
          ne(users.id, id),
        ),
      )
      .limit(1);

    if (duplicate) {
      return apiError(
        409,
        "USER_EXISTS",
        "Nomor karyawan tersebut sudah terdaftar.",
      );
    }
  }

  await ensureDivisionExists(divisionId);

  const updates: Partial<typeof users.$inferInsert> = {};

  if (nomorKaryawan !== undefined) updates.nomorKaryawan = nomorKaryawan;
  if (nama !== undefined) updates.nama = nama;
  if (role !== undefined) updates.role = role;
  if (divisionId !== undefined) updates.divisionId = divisionId;
  if (allowGalleryUpload !== undefined) {
    updates.allowGalleryUpload = allowGalleryUpload;
  }
  if (allowLocationTracking !== undefined) {
    updates.allowLocationTracking = allowLocationTracking;
  }
  if (allowDirectReport !== undefined) {
    updates.allowDirectReport = allowDirectReport;
  }
  if (isActive !== undefined) updates.isActive = isActive;
  if (password !== undefined) {
    updates.passwordHash = await bcrypt.hash(password, 10);
  }

  try {
    await db.update(users).set(updates).where(eq(users.id, id));
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return apiError(
        409,
        "USER_EXISTS",
        "Nomor karyawan tersebut sudah terdaftar.",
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

  const updated = await findManagedUserById(id);
  return apiSuccess(updated);
});

export const DELETE = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID karyawan");

  const existing = await findManagedUserById(id);

  if (!existing) {
    return apiError(404, "USER_NOT_FOUND", "Karyawan tidak ditemukan.");
  }

  const [{ value: reportCount }] = await db
    .select({ value: count() })
    .from(workReports)
    .where(eq(workReports.userId, id));

  if (reportCount > 0) {
    return apiError(
      409,
      "USER_IN_USE",
      "Karyawan tidak dapat dihapus karena sudah memiliki riwayat laporan kerja.",
      { reports: reportCount },
    );
  }

  try {
    await db.delete(users).where(eq(users.id, id));
  } catch (error) {
    if (isForeignKeyError(error)) {
      return apiError(
        409,
        "USER_IN_USE",
        "Karyawan tidak dapat dihapus karena masih memiliki data terkait.",
      );
    }

    throw error;
  }

  return apiNoContent();
});

export const OPTIONS = preflight;
