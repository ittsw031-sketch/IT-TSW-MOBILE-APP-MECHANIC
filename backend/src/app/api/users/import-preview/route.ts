import { requireRole } from "@/lib/auth";
import { apiRoute, apiSuccess, preflight } from "@/lib/http";
import {
  parseUserImport,
  readExcelFile,
  readFormData,
  toImportPreviewRow,
} from "@/lib/user-import";

export const POST = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const form = await readFormData(request);
  const file = await readExcelFile(form);
  const parsed = await parseUserImport(file.buffer);

  return apiSuccess({
    fileName: file.fileName,
    sheetName: parsed.sheetName,
    headerRow: parsed.headerRow,
    totalRows: parsed.totalRows,
    validCount: parsed.validCount,
    invalidCount: parsed.invalidCount,
    duplicateCount: parsed.duplicateCount,
    rows: parsed.rows.map(toImportPreviewRow),
  });
});

export const OPTIONS = preflight;
