import { apiRequest } from "./client";
import type { AuthUser, LoginInput, LoginResult } from "@/types/auth";

/**
 * Login memakai Nomor Karyawan & Password.
 * Backend mengembalikan `{ data: { token, user } }`.
 */
export function login(input: LoginInput): Promise<LoginResult> {
  return apiRequest<LoginResult>("/api/auth/login", {
    method: "POST",
    body: input,
    timeoutMs: 20000,
  });
}

/**
 * Ambil profil terbaru pengguna aktif. Dipakai saat memulihkan sesi agar
 * role/izin selalu mengikuti data terbaru di database.
 */
export async function fetchMe(token: string): Promise<AuthUser> {
  const data = await apiRequest<{ user: AuthUser }>("/api/auth/me", {
    token,
  });

  return data.user;
}
