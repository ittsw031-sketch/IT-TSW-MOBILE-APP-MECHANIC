import { requireRole } from "@/lib/auth";
import { apiRoute, apiSuccess, preflight } from "@/lib/http";
import { confirmMachineImport } from "@/lib/machine-import";
import {
  readExcelFile,
  readFormData,
  readSelectedRowNumbers,
} from "@/lib/user-import";

/** Import baris terpilih; tipe/posisi baru dibuat otomatis. */
export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const form = await readFormData(request);
  const file = await readExcelFile(form);
  const rowNumbers = readSelectedRowNumbers(form.get("rowNumbers"));
  const result = await confirmMachineImport(file.buffer, rowNumbers);

  return apiSuccess(result, 201);
});

export const OPTIONS = preflight;
