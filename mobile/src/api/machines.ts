import { apiRequest } from "./client";
import type { MachineInput } from "@/types/admin";
import type { Machine } from "@/types/report";

/** Daftar mesin untuk pilihan laporan; tersedia untuk semua role aktif. */
export function fetchMachines(token: string): Promise<Machine[]> {
  return apiRequest<Machine[]>("/api/machines", {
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
