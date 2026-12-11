import { eq } from "drizzle-orm";
import { db } from "@/db";
import { divisions } from "@/db/schema";
import { ApiError } from "./http";

export async function findDivisionById(id: number) {
  const [row] = await db
    .select()
    .from(divisions)
    .where(eq(divisions.id, id))
    .limit(1);

  return row ?? null;
}

/**
 * Memastikan divisi yang direferensikan mesin/user benar-benar ada.
 * Dipakai pada create/update agar kesalahan referensi jelas (400), bukan
 * error foreign key mentah.
 */
export async function ensureDivisionExists(
  divisionId: number | null | undefined,
): Promise<void> {
  if (divisionId === null || divisionId === undefined) {
    return;
  }

  const division = await findDivisionById(divisionId);

  if (!division) {
    throw new ApiError(
      400,
      "INVALID_DIVISION",
      "Divisi yang dipilih tidak ditemukan.",
    );
  }
}
