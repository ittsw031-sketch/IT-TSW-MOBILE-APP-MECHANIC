import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  divisions,
  machinePositions,
  machines,
  machineTypes,
} from "@/db/schema";
import { normalizeScannedCode } from "./barcode";
import { resolvePublicFileUrl } from "./reports";

export type MachineStatus = "normal" | "rusak" | "maintenance";

type MachineRow = {
  id: number;
  kodeMesin: string;
  namaMesin: string;
  divisionId: number | null;
  divisionNama: string | null;
  merkTipe: string | null;
  status: MachineStatus;
  machineTypeId: number | null;
  machineTypeKode: string | null;
  machineTypeNama: string | null;
  positionId: number | null;
  positionKode: string | null;
  positionNama: string | null;
  noMesin: number | null;
  barcodeCode: string | null;
  photoPath: string | null;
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
  machineTypeId: number | null;
  machineType: { id: number; kodeType: string; namaType: string } | null;
  positionId: number | null;
  position: { id: number; kodePosition: string; namaPosition: string } | null;
  noMesin: number | null;
  barcodeCode: string | null;
  photoUrl: string | null;
  updatedAt: Date | null;
};

/**
 * Kolom mesin lengkap termasuk master tipe/posisi. Pemakai selection ini wajib
 * melakukan leftJoin ke `divisions`, `machineTypes`, dan `machinePositions`.
 */
export const machineSelection = {
  id: machines.id,
  kodeMesin: machines.kodeMesin,
  namaMesin: machines.namaMesin,
  divisionId: machines.divisionId,
  divisionNama: divisions.namaDivisi,
  merkTipe: machines.merkTipe,
  status: machines.status,
  machineTypeId: machines.machineTypeId,
  machineTypeKode: machineTypes.kodeType,
  machineTypeNama: machineTypes.namaType,
  positionId: machines.positionId,
  positionKode: machinePositions.kodePosition,
  positionNama: machinePositions.namaPosition,
  noMesin: machines.noMesin,
  barcodeCode: machines.barcodeCode,
  photoPath: machines.photoPath,
  updatedAt: machines.updatedAt,
} as const;

export function toMachineResponse(
  row: MachineRow,
  request?: Request,
): MachineResponse {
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
    machineTypeId: row.machineTypeId,
    machineType:
      row.machineTypeId !== null &&
      row.machineTypeKode !== null &&
      row.machineTypeNama !== null
        ? {
            id: row.machineTypeId,
            kodeType: row.machineTypeKode,
            namaType: row.machineTypeNama,
          }
        : null,
    positionId: row.positionId,
    position:
      row.positionId !== null &&
      row.positionKode !== null &&
      row.positionNama !== null
        ? {
            id: row.positionId,
            kodePosition: row.positionKode,
            namaPosition: row.positionNama,
          }
        : null,
    noMesin: row.noMesin,
    barcodeCode: row.barcodeCode,
    photoUrl: request
      ? resolvePublicFileUrl(row.photoPath, request)
      : row.photoPath,
    updatedAt: row.updatedAt,
  };
}

/** Query dasar mesin lengkap dengan join master. */
export const machineQuery = {
  selection: machineSelection,
  from: () => db.select(machineSelection).from(machines),
} as const;

export async function findMachineById(
  id: number,
  request?: Request,
): Promise<MachineResponse | null> {
  const [row] = await db
    .select(machineSelection)
    .from(machines)
    .leftJoin(divisions, eq(machines.divisionId, divisions.id))
    .leftJoin(machineTypes, eq(machines.machineTypeId, machineTypes.id))
    .leftJoin(
      machinePositions,
      eq(machines.positionId, machinePositions.id),
    )
    .where(eq(machines.id, id))
    .limit(1);

  return row ? toMachineResponse(row, request) : null;
}

/** Mencari mesin berdasarkan teks QR (`TYPE-POS-NO`). */
export async function findMachineByBarcode(
  rawCode: string,
  request?: Request,
): Promise<MachineResponse | null> {
  const code = normalizeScannedCode(rawCode);

  if (!code) {
    return null;
  }

  const [row] = await db
    .select(machineSelection)
    .from(machines)
    .leftJoin(divisions, eq(machines.divisionId, divisions.id))
    .leftJoin(machineTypes, eq(machines.machineTypeId, machineTypes.id))
    .leftJoin(
      machinePositions,
      eq(machines.positionId, machinePositions.id),
    )
    .where(eq(machines.barcodeCode, code))
    .limit(1);

  return row ? toMachineResponse(row, request) : null;
}
