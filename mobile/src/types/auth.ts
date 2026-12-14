/** Peran pengguna, selaras dengan enum `users.role` di backend. */
export type UserRole = "admin" | "mekanik";

/** Divisi ringkas yang dikirim backend pada profil pengguna. */
export type AuthDivision = {
  id: number;
  namaDivisi: string;
};

/**
 * Profil pengguna yang dikembalikan `POST /api/auth/login` dan
 * `GET /api/auth/me`.
 */
export type AuthUser = {
  id: number;
  nomorKaryawan: string;
  nama: string;
  role: UserRole;
  isActive: boolean;
  divisionId: number | null;
  division: AuthDivision | null;
  allowGalleryUpload: boolean;
  allowLocationTracking: boolean;
  allowDirectReport: boolean;
};

/** Payload login yang diterima backend. */
export type LoginInput = {
  nomorKaryawan: string;
  password: string;
};

/** Data pada response login: token JWT + profil pengguna. */
export type LoginResult = {
  token: string;
  user: AuthUser;
};
