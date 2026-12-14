import { requireRole } from "@/lib/auth";
import { apiRoute, apiSuccess, preflight } from "@/lib/http";
import { parseMachineImport, toMachineImportPreviewRow } from "@/lib/machine-import";
import {
  readExcelFile,
  readFormData,
} from "@/lib/user-import";

/** Preview import master mesin; tidak menulis apa pun ke database. */
export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const form = await readFormData(request);
  const file = await readExcelFile(form);
  const parsed = await parseMachineImport(file.buffer);

  return apiSuccess({
    fileName: file.fileName,
    sheetName: parsed.sheetName,
    headerRow: parsed.headerRow,
    totalRows: parsed.totalRows,
    totalUnits: parsed.totalUnits,
    validCount: parsed.validCount,
    invalidCount: parsed.invalidCount,
    duplicateCount: parsed.duplicateCount,
    rows: parsed.rows.map(toMachineImportPreviewRow),
  });
});

export const OPTIONS = preflight;
