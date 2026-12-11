import { apiRequest } from "./client";
import type { Division, DivisionInput } from "@/types/admin";

export function fetchDivisions(token: string): Promise<Division[]> {
  return apiRequest<Division[]>("/api/divisions", {
    token,
    timeoutMs: 20000,
  });
}

export function createDivision(
  token: string,
  input: DivisionInput,
): Promise<Division> {
  return apiRequest<Division>("/api/divisions", {
    method: "POST",
    body: input,
    token,
  });
}

export function updateDivision(
  token: string,
  id: number,
  input: Partial<DivisionInput>,
): Promise<Division> {
  return apiRequest<Division>(`/api/divisions/${id}`, {
    method: "PUT",
    body: input,
    token,
  });
}

/** DELETE mengembalikan 204; error 409 `DIVISION_IN_USE` bila masih dipakai. */
export function deleteDivision(token: string, id: number): Promise<void> {
  return apiRequest<void>(`/api/divisions/${id}`, {
    method: "DELETE",
    token,
  });
}
