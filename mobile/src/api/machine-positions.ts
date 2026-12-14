import { apiRequest } from "./client";
import type { MachinePosition, MachinePositionInput } from "@/types/admin";

export function fetchMachinePositions(
  token: string,
): Promise<MachinePosition[]> {
  return apiRequest<MachinePosition[]>("/api/machine-positions", {
    token,
    timeoutMs: 20000,
  });
}

export function createMachinePosition(
  token: string,
  input: MachinePositionInput,
): Promise<MachinePosition> {
  return apiRequest<MachinePosition>("/api/machine-positions", {
    method: "POST",
    body: input,
    token,
  });
}

export function updateMachinePosition(
  token: string,
  id: number,
  input: Partial<MachinePositionInput>,
): Promise<MachinePosition> {
  return apiRequest<MachinePosition>(`/api/machine-positions/${id}`, {
    method: "PUT",
    body: input,
    token,
  });
}

export function deleteMachinePosition(
  token: string,
  id: number,
): Promise<void> {
  return apiRequest<void>(`/api/machine-positions/${id}`, {
    method: "DELETE",
    token,
  });
}
