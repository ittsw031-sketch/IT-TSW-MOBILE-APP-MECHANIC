import { apiRequest } from "./client";
import type {
  AdminUser,
  CreateUserInput,
  ImportConfirmResult,
  ImportPreview,
  PickedExcelFile,
  UpdateUserInput,
} from "@/types/admin";

/** Daftar seluruh karyawan; khusus admin. */
export function fetchUsers(token: string): Promise<AdminUser[]> {
  return apiRequest<AdminUser[]>("/api/users", {
    token,
    timeoutMs: 30000,
  });
}

export function createUser(
  token: string,
  input: CreateUserInput,
): Promise<AdminUser> {
  return apiRequest<AdminUser>("/api/users", {
    method: "POST",
    body: input,
    token,
  });
}

export function updateUser(
  token: string,
  id: number,
  input: UpdateUserInput,
): Promise<AdminUser> {
  return apiRequest<AdminUser>(`/api/users/${id}`, {
    method: "PUT",
    body: input,
    token,
  });
}

/** Reset password memakai endpoint update dengan field `password`. */
export function resetUserPassword(
  token: string,
  id: number,
  password: string,
): Promise<AdminUser> {
  return updateUser(token, id, { password });
}

/** DELETE mengembalikan 204; error 409 `USER_IN_USE` bila punya laporan. */
export function deleteUser(token: string, id: number): Promise<void> {
  return apiRequest<void>(`/api/users/${id}`, {
    method: "DELETE",
    token,
  });
}

function toFilePart(file: PickedExcelFile): Blob {
  return {
    uri: file.uri,
    name: file.name,
    type: file.mimeType,
  } as unknown as Blob;
}

export function previewUserImport(
  token: string,
  file: PickedExcelFile,
): Promise<ImportPreview> {
  const form = new FormData();
  form.append("file", toFilePart(file));

  return apiRequest<ImportPreview>("/api/users/import-preview", {
    method: "POST",
    body: form,
    token,
    timeoutMs: 120000,
  });
}

/**
 * Konfirmasi import mengunggah ulang file yang sama dan hanya baris terpilih.
 * `rowNumbers` dikirim sebagai JSON array sesuai kontrak backend.
 */
export function confirmUserImport(
  token: string,
  file: PickedExcelFile,
  rowNumbers: number[],
): Promise<ImportConfirmResult> {
  const form = new FormData();
  form.append("file", toFilePart(file));
  form.append("rowNumbers", JSON.stringify(rowNumbers));

  return apiRequest<ImportConfirmResult>("/api/users/import-confirm", {
    method: "POST",
    body: form,
    token,
    timeoutMs: 120000,
  });
}
