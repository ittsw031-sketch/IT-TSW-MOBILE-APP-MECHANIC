import bcrypt from "bcryptjs";
import { z } from "zod";
import { findUserByNomorKaryawan, toAuthUser } from "@/lib/auth";
import {
  apiError,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";
import { signToken } from "@/lib/jwt";

const loginSchema = z.object({
  nomorKaryawan: z
    .string({ error: "Nomor karyawan wajib diisi." })
    .trim()
    .min(1, "Nomor karyawan wajib diisi.")
    .max(50, "Nomor karyawan maksimal 50 karakter."),
  password: z
    .string({ error: "Password wajib diisi." })
    .min(1, "Password wajib diisi.")
    .max(200, "Password maksimal 200 karakter."),
});

export const POST = apiRoute(async (request) => {
  const body = await readJson(request);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const { nomorKaryawan, password } = parsed.data;
  const user = await findUserByNomorKaryawan(nomorKaryawan);

  if (!user) {
    return apiError(
      401,
      "INVALID_CREDENTIALS",
      "Nomor karyawan atau password salah.",
    );
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);

  if (!passwordValid) {
    return apiError(
      401,
      "INVALID_CREDENTIALS",
      "Nomor karyawan atau password salah.",
    );
  }

  if (!user.isActive) {
    return apiError(
      403,
      "ACCOUNT_INACTIVE",
      "Akun Anda dinonaktifkan. Hubungi Admin Mekanik.",
    );
  }

  const token = await signToken({ id: user.id, role: user.role });

  return apiSuccess({
    token,
    user: toAuthUser(user),
  });
});

export const OPTIONS = preflight;
