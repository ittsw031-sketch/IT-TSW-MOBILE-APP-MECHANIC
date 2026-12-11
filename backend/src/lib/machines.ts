import { eq } from "drizzle-orm";
import { db } from "@/db";
import { divisions, machines } from "@/db/schema";

export type MachineStatus = "normal" | "rusak" | "maintenance";

type MachineRow = {
  id: number;
  kodeMesin: string;
  namaMesin: string;
  divisionId: number | null;
  divisionNama: string | null;
  merkTipe: string | null;
  status: MachineStatus;
  updatedAt: Date | null;
};

export type MachineResponse = {
  id: number;
  kodeMesin: string;
  namaMesin: string;
  divisionId: number | null;
  division: { id: number; namaDivisi: string } | null;
  merkTipe: string | null;
  status: MachineStatus;
  updatedAt: Date | null;
};

export const machineSelection = {
  id: machines.id,
  kodeMesin: machines.kodeMesin,
  namaMesin: machines.namaMesin,
  divisionId: machines.divisionId,
  divisionNama: divisions.namaDivisi,
  merkTipe: machines.merkTipe,
  status: machines.status,
  updatedAt: machines.updatedAt,
} as const;

export function toMachineResponse(row: MachineRow): MachineResponse {
  return {
    id: row.id,
    kodeMesin: row.kodeMesin,
    namaMesin: row.namaMesin,
    divisionId: row.divisionId,
    division:
      row.divisionId !== null && row.divisionNama !== null
        ? { id: row.divisionId, namaDivisi: row.divisionNama }
        : null,
    merkTipe: row.merkTipe,
    status: row.status,
    updatedAt: row.updatedAt,
  };
}

export async function findMachineById(
  id: number,
): Promise<MachineResponse | null> {
  const [row] = await db
    .select(machineSelection)
    .from(machines)
    .leftJoin(divisions, eq(machines.divisionId, divisions.id))
    .where(eq(machines.id, id))
    .limit(1);

  return row ? toMachineResponse(row) : null;
}
