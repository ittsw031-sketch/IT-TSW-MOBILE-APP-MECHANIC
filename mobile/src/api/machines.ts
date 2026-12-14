import { apiRequest, buildApiUrl } from "./client";
import { normalizePhotoFileUri } from "./reports";
import type {
  MachineBulkInput,
  MachineBulkResult,
  MachineImportConfirmResult,
  MachineImportPreview,
  MachineInput,
  PickedExcelFile,
} from "@/types/admin";
import type { MachineHistoryItem, MachineScanResult } from "@/types/machine";
import type { Machine, MachineStatus, ReportPhotoInput } from "@/types/report";

export type FetchMachinesParams = {
  search?: string;
  machineTypeId?: number | null;
  positionId?: number | null;
  divisionId?: number | null;
  status?: MachineStatus;
  limit?: number;
  offset?: number;
};

function buildQuery(params: FetchMachinesParams): string {
  const query = new URLSearchParams();

  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.machineTypeId) {
    query.set("machineTypeId", String(params.machineTypeId));
  }
  if (params.positionId) query.set("positionId", String(params.positionId));
  if (params.divisionId) query.set("divisionId", String(params.divisionId));
  if (params.status) query.set("status", params.status);
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  if (params.offset !== undefined) query.set("offset", String(params.offset));

  const text = query.toString();
  return text ? `?${text}` : "";
}

/**
 * Daftar mesin untuk pilihan laporan dan admin.
 * Mendukung pencarian/paginasi server agar 1.000+ unit tetap ringan.
 */
export function fetchMachines(
  token: string,
  params: FetchMachinesParams = {},
): Promise<Machine[]> {
  return apiRequest<Machine[]>(`/api/machines${buildQuery(params)}`, {
    token,
    timeoutMs: 20000,
  });
}

export function fetchMachine(token: string, id: number): Promise<Machine> {
  return apiRequest<Machine>(`/api/machines/${id}`, {
    token,
    timeoutMs: 20000,
  });
}

export function createMachine(
  token: string,
  input: MachineInput,
): Promise<Machine> {
  return apiRequest<Machine>("/api/machines", {
    method: "POST",
    body: input,
    token,
  });
}

export function updateMachine(
  token: string,
  id: number,
  input: Partial<MachineInput>,
): Promise<Machine> {
  return apiRequest<Machine>(`/api/machines/${id}`, {
    method: "PUT",
    body: input,
    token,
  });
}

/** DELETE mengembalikan 204; error 409 `MACHINE_IN_USE` bila punya laporan. */
export function deleteMachine(token: string, id: number): Promise<void> {
  return apiRequest<void>(`/api/machines/${id}`, {
    method: "DELETE",
    token,
  });
}

/** Tambah unit dalam rentang nomor, mis. 1-512. */
export function bulkCreateMachines(
  token: string,
  input: MachineBulkInput,
): Promise<MachineBulkResult> {
  return apiRequest<MachineBulkResult>("/api/machines/bulk", {
    method: "POST",
    body: input,
    token,
  });
}

/** Membuat sesi scan 30 menit dari teks QR. */
export function scanMachine(
  token: string,
  code: string,
): Promise<MachineScanResult> {
  return apiRequest<MachineScanResult>("/api/machines/scan", {
    method: "POST",
    body: { code },
    token,
    timeoutMs: 20000,
  });
}

export function fetchScanSession(
  token: string,
  scanId: number,
): Promise<MachineScanResult> {
  return apiRequest<MachineScanResult>(`/api/machines/scans/${scanId}`, {
    token,
    timeoutMs: 20000,
  });
}

export function cancelScanSession(
  token: string,
  scanId: number,
): Promise<void> {
  return apiRequest<void>(`/api/machines/scans/${scanId}`, {
    method: "DELETE",
    token,
  });
}

export type MachineReportsResponse = {
  machine: Machine;
  history: MachineHistoryItem[];
};

export function fetchMachineReports(
  token: string,
  machineId: number,
): Promise<MachineReportsResponse> {
  return apiRequest<MachineReportsResponse>(
    `/api/machines/${machineId}/reports`,
    { token, timeoutMs: 20000 },
  );
}

function toPhotoPart(photo: ReportPhotoInput): Blob {
  const mimeType = photo.mimeType?.trim() || "image/jpeg";
  const extension =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
        ? "webp"
        : "jpg";

  return {
    uri: normalizePhotoFileUri(photo.uri, "before"),
    name: photo.fileName?.trim() || `machine-${Date.now()}.${extension}`,
    type: mimeType,
  } as unknown as Blob;
}

export function uploadMachinePhoto(
  token: string,
  machineId: number,
  photo: ReportPhotoInput,
): Promise<Machine> {
  const form = new FormData();
  form.append("photo", toPhotoPart(photo));

  return apiRequest<Machine>(`/api/machines/${machineId}/photo`, {
    method: "POST",
    body: form,
    token,
    timeoutMs: 120_000,
  });
}

export function deleteMachinePhoto(
  token: string,
  machineId: number,
): Promise<{ id: number; photoUrl: null }> {
  return apiRequest<{ id: number; photoUrl: null }>(
    `/api/machines/${machineId}/photo`,
    { method: "DELETE", token },
  );
}

function toExcelPart(file: PickedExcelFile): Blob {
  return {
    uri: normalizePhotoFileUri(file.uri, "before"),
    name: file.name,
    type:
      file.mimeType ||
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  } as unknown as Blob;
}

export function previewMachineImport(
  token: string,
  file: PickedExcelFile,
): Promise<MachineImportPreview> {
  const form = new FormData();
  form.append("file", toExcelPart(file));

  return apiRequest<MachineImportPreview>("/api/machines/import-preview", {
    method: "POST",
    body: form,
    token,
    timeoutMs: 120_000,
  });
}

export function confirmMachineImport(
  token: string,
  file: PickedExcelFile,
  rowNumbers: number[],
): Promise<MachineImportConfirmResult> {
  const form = new FormData();
  form.append("file", toExcelPart(file));
  form.append("rowNumbers", JSON.stringify(rowNumbers));

  return apiRequest<MachineImportConfirmResult>("/api/machines/import-confirm", {
    method: "POST",
    body: form,
    token,
    timeoutMs: 300_000,
  });
}

/**
 * URL halaman label QR siap cetak. Token disertakan sebagai query agar dapat
 * dibuka langsung di browser; endpoint tetap memvalidasi role admin.
 */
export function buildMachineLabelsUrl(
  token: string,
  params: { machineTypeId?: number | null; positionId?: number | null; search?: string; limit?: number } = {},
): string {
  const query = new URLSearchParams();
  query.set("token", token);

  if (params.machineTypeId) {
    query.set("machineTypeId", String(params.machineTypeId));
  }
  if (params.positionId) query.set("positionId", String(params.positionId));
  if (params.search?.trim()) query.set("search", params.search.trim());
  query.set("limit", String(params.limit ?? 60));

  return buildApiUrl(`/api/machines/labels?${query.toString()}`);
}
