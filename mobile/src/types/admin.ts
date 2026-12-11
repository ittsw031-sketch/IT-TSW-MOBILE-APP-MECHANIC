import type { UserRole } from "./auth";
import type { MachineStatus } from "./report";

/** Data karyawan dari `GET /api/users` (tanpa hash password). */
export type AdminUser = {
  id: number;
  nomorKaryawan: string;
  nama: string;
  role: UserRole;
  isActive: boolean;
  divisionId: number | null;
  division: { id: number; namaDivisi: string } | null;
  allowGalleryUpload: boolean;
  allowLocationTracking: boolean;
  createdAt: string | null;
};

export type CreateUserInput = {
  nomorKaryawan: string;
  nama: string;
  password: string;
  role: UserRole;
  divisionId: number | null;
  allowGalleryUpload: boolean;
  allowLocationTracking: boolean;
  isActive: boolean;
};

export type UpdateUserInput = {
  nomorKaryawan?: string;
  nama?: string;
  password?: string;
  role?: UserRole;
  divisionId?: number | null;
  allowGalleryUpload?: boolean;
  allowLocationTracking?: boolean;
  isActive?: boolean;
};

/** Data divisi dari `GET /api/divisions`. */
export type Division = {
  id: number;
  namaDivisi: string;
  keterangan: string | null;
  createdAt: string | null;
};

export type DivisionInput = {
  namaDivisi: string;
  keterangan: string | null;
};

export type MachineInput = {
  kodeMesin: string;
  namaMesin: string;
  divisionId: number | null;
  merkTipe: string | null;
  status: MachineStatus;
};

/** File Excel lokal yang dipilih lewat expo-document-picker. */
export type PickedExcelFile = {
  uri: string;
  name: string;
  size: number | null;
  mimeType: string;
};

export type ImportRowError = {
  field: string;
  code: string;
  message: string;
};

export type ImportRowStatus = "valid" | "invalid" | "duplicate";

export type ImportPreviewRow = {
  rowNumber: number;
  nomorKaryawan: string;
  nama: string;
  divisi: string;
  divisionId: number | null;
  role: string;
  useDefaultPassword: boolean;
  status: ImportRowStatus;
  errors: ImportRowError[];
};

export type ImportPreview = {
  fileName: string;
  sheetName: string;
  headerRow: number;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  rows: ImportPreviewRow[];
};

export type ImportConfirmResult = {
  importedCount: number;
  users: AdminUser[];
};
