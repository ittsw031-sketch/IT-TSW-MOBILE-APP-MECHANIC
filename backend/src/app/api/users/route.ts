import bcrypt from "bcryptjs";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { divisions, users } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { ensureDivisionExists } from "@/lib/divisions";
import {
  apiError,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";
import { isDuplicateEntryError, isForeignKeyError } from "@/lib/route-utils";
import {
  findManagedUserById,
  toUserResponse,
  userSelection,
} from "@/lib/users";

const createUserSchema = z.object({
  nomorKaryawan: z
    .string({ error: "Nomor karyawan wajib diisi." })
    .trim()
    .min(1, "Nomor karyawan wajib diisi.")
    .max(50, "Nomor karyawan maksimal 50 karakter."),
  nama: z
    .string({ error: "Nama wajib diisi." })
    .trim()
    .min(1, "Nama wajib diisi.")
    .max(100, "Nama maksimal 100 karakter."),
  password: z
    .string({ error: "Password wajib diisi." })
    .min(6, "Password minimal 6 karakter.")
    .max(200, "Password maksimal 200 karakter."),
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
});

export const GET = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const rows = await db
    .select(userSelection)
    .from(users)
    .leftJoin(divisions, eq(users.divisionId, divisions.id))
    .orderBy(asc(users.nomorKaryawan));

  return apiSuccess(rows.map(toUserResponse));
});

export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const body = await readJson(request);
  const parsed = createUserSchema.safeParse(body);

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

  const [duplicate] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.nomorKaryawan, nomorKaryawan))
    .limit(1);

  if (duplicate) {
    return apiError(
      409,
      "USER_EXISTS",
      "Nomor karyawan tersebut sudah terdaftar.",
    );
  }

  await ensureDivisionExists(divisionId);

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const [inserted] = await db
      .insert(users)
      .values({
        nomorKaryawan,
        nama,
        passwordHash,
        role: role ?? "mekanik",
        divisionId: divisionId ?? null,
        allowGalleryUpload: allowGalleryUpload ?? false,
        allowLocationTracking: allowLocationTracking ?? true,
        allowDirectReport: allowDirectReport ?? false,
        isActive: isActive ?? true,
      })
      .$returningId();

    const created = await findManagedUserById(inserted.id);

    return apiSuccess(created, 201);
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
});

export const OPTIONS = preflight;
