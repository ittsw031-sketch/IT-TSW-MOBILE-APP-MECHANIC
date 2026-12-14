import { apiRequest } from "./client";
import type { MachineType, MachineTypeInput } from "@/types/admin";

export function fetchMachineTypes(token: string): Promise<MachineType[]> {
  return apiRequest<MachineType[]>("/api/machine-types", {
    token,
    timeoutMs: 20000,
  });
}

export function createMachineType(
  token: string,
  input: MachineTypeInput,
): Promise<MachineType> {
  return apiRequest<MachineType>("/api/machine-types", {
    method: "POST",
    body: input,
    token,
  });
}

export function updateMachineType(
  token: string,
  id: number,
  input: Partial<MachineTypeInput>,
): Promise<MachineType> {
  return apiRequest<MachineType>(`/api/machine-types/${id}`, {
    method: "PUT",
    body: input,
    token,
  });
}

export function deleteMachineType(token: string, id: number): Promise<void> {
  return apiRequest<void>(`/api/machine-types/${id}`, {
    method: "DELETE",
    token,
  });
}
