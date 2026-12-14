import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { machinePositions, machines, machineTypes } from "@/db/schema";
import { buildCodeBase, buildUniqueCode, formatBarcodeCode } from "./barcode";
import { ApiError } from "./http";

/**
 * Parser import master mesin dari file `DATA MESIN ALL_TSW.xlsx`.
 *
 * Sheet berisi dua blok berdampingan dengan header yang sama:
 *   NO | POSITION | MACHINE TYPE | TOTAL QTY | TOTAL QTY | REMARK
 * Kolom TOTAL QTY pertama berisi jumlah unit per tipe mesin; kolom kedua
 * adalah subtotal per POSITION dan tidak dipakai sebagai jumlah unit.
 *
 * POSITION sering berupa merged cell, sehingga nilainya diwariskan ke baris
 * di bawahnya (forward-fill) per blok.
 */

export type MachineImportRowError = {
  field: string;
  code: string;
  message: string;
};

export type MachineImportRowStatus = "valid" | "invalid" | "duplicate";

export type ParsedMachineRow = {
  rowNumber: number;
  block: number;
  positionName: string;
  machineTypeName: string;
  totalUnits: number;
  remark: string | null;
};

export type MachineImportRow = ParsedMachineRow & {
  machineTypeId: number | null;
  positionId: number | null;
  existingUnits: number;
  remainingUnits: number;
  barcodePrefix: string;
  status: MachineImportRowStatus;
  errors: MachineImportRowError[];
};

export type ParsedMachineImport = {
  sheetName: string;
  headerRow: number;
  totalRows: number;
  totalUnits: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  rows: MachineImportRow[];
};

const MAX_UNITS_PER_ROW = 5000;

function normalizeName(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, " ");
}

function cellText(row: ExcelJS.Row, column: number): string {
  return (row.getCell(column).text ?? "").trim();
}

function cellNumber(row: ExcelJS.Row, column: number): number {
  const value = row.getCell(column).value;

  if (typeof value === "number") {
    return value;
  }

  if (value && typeof value === "object") {
    if ("result" in value && typeof value.result === "number") {
      return value.result;
    }

    if ("richText" in value && Array.isArray(value.richText)) {
      const text = value.richText.map((part) => part.text).join("");
      const parsed = Number(text.replace(/[^\d.-]/g, ""));
      return Number.isFinite(parsed) ? parsed : 0;
    }
  }

  const parsed = Number(
    (row.getCell(column).text ?? "").replace(/[^\d.-]/g, ""),
  );

  return Number.isFinite(parsed) ? parsed : 0;
}

type BlockInfo = {
  index: number;
  typeColumn: number;
  positionColumn: number;
  qtyColumn: number;
  remarkColumn: number;
};

function detectHeader(worksheet: ExcelJS.Worksheet): {
  headerRow: number;
  blocks: BlockInfo[];
} {
  const maxScan = Math.min(worksheet.rowCount, 12);

  for (let rowNumber = 1; rowNumber <= maxScan; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const typeColumns: number[] = [];

    row.eachCell({ includeEmpty: false }, (cell, columnNumber) => {
      const text = normalizeName(cell.text ?? "");

      if (text === "MACHINE TYPE") {
        typeColumns.push(columnNumber);
      }
    });

    if (typeColumns.length > 0) {
      return {
        headerRow: rowNumber,
        blocks: typeColumns
          .sort((a, b) => a - b)
          .map((typeColumn, index) => ({
            index,
            typeColumn,
            positionColumn: typeColumn - 1,
            qtyColumn: typeColumn + 1,
            remarkColumn: typeColumn + 3,
          })),
      };
    }
  }

  throw new ApiError(
    400,
    "INVALID_EXCEL_HEADER",
    "Header 'MACHINE TYPE' tidak ditemukan. Gunakan format DATA MESIN ALL_TSW.",
    { required: ["POSITION", "MACHINE TYPE", "TOTAL QTY"] },
  );
}

async function loadWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new ApiError(
      400,
      "INVALID_EXCEL_FILE",
      "File Excel tidak dapat dibaca. Pastikan file berformat .xlsx yang valid.",
    );
  }

  return workbook;
}

function extractRows(
  worksheet: ExcelJS.Worksheet,
  headerRow: number,
  blocks: BlockInfo[],
): ParsedMachineRow[] {
  const positionByBlock = new Map<number, string>();
  const merged = new Map<string, ParsedMachineRow>();

  for (
    let rowNumber = headerRow + 1;
    rowNumber <= worksheet.rowCount;
    rowNumber += 1
  ) {
    const row = worksheet.getRow(rowNumber);

    for (const block of blocks) {
      const positionText = cellText(row, block.positionColumn);

      if (positionText) {
        positionByBlock.set(block.index, positionText);
      }

      const positionName = positionByBlock.get(block.index) ?? "";
      const machineTypeName = cellText(row, block.typeColumn).replace(
        /\s+/g,
        " ",
      );
      const typeKey = normalizeName(machineTypeName);

      if (!machineTypeName || typeKey === "TOTAL") {
        continue;
      }

      if (!positionName) {
        continue;
      }

      const totalUnits = Math.trunc(cellNumber(row, block.qtyColumn));
      const remark = cellText(row, block.remarkColumn) || null;
      const key = `${normalizeName(positionName)}|${typeKey}`;
      const existing = merged.get(key);

      if (existing) {
        // Baris ganda dalam satu file dijumlahkan agar tidak ada unit hilang.
        existing.totalUnits += Math.max(0, totalUnits);
        continue;
      }

      merged.set(key, {
        rowNumber,
        block: block.index,
        positionName,
        machineTypeName,
        totalUnits,
        remark,
      });
    }
  }

  return [...merged.values()].sort((a, b) => a.rowNumber - b.rowNumber);
}

/** Membaca file Excel dan memvalidasi baris terhadap master yang sudah ada. */
export async function parseMachineImport(
  buffer: Buffer,
): Promise<ParsedMachineImport> {
  const workbook = await loadWorkbook(buffer);
  const worksheet =
    workbook.getWorksheet("2026") ??
    workbook.worksheets.find((sheet) => sheet.rowCount > 0);

  if (!worksheet) {
    throw new ApiError(
      400,
      "INVALID_EXCEL_FILE",
      "File Excel tidak memiliki worksheet.",
    );
  }

  const { headerRow, blocks } = detectHeader(worksheet);
  const parsedRows = extractRows(worksheet, headerRow, blocks);

  const [typeRows, positionRows, machineRows] = await Promise.all([
    db
      .select({
        id: machineTypes.id,
        kodeType: machineTypes.kodeType,
        namaType: machineTypes.namaType,
      })
      .from(machineTypes),
    db
      .select({
        id: machinePositions.id,
        kodePosition: machinePositions.kodePosition,
        namaPosition: machinePositions.namaPosition,
      })
      .from(machinePositions),
    db
      .select({
        machineTypeId: machines.machineTypeId,
        positionId: machines.positionId,
      })
      .from(machines),
  ]);

  const typeByName = new Map(
    typeRows.map((row) => [normalizeName(row.namaType), row]),
  );
  const positionByName = new Map(
    positionRows.map((row) => [normalizeName(row.namaPosition), row]),
  );

  const unitCounts = new Map<string, number>();

  for (const row of machineRows) {
    if (row.machineTypeId === null || row.positionId === null) {
      continue;
    }

    const key = `${row.machineTypeId}:${row.positionId}`;
    unitCounts.set(key, (unitCounts.get(key) ?? 0) + 1);
  }

  const typeCodes = new Set(typeRows.map((row) => row.kodeType));
  const positionCodes = new Set(positionRows.map((row) => row.kodePosition));
  const previewCodes = new Map<string, string>();

  const rows: MachineImportRow[] = parsedRows.map((row) => {
    const errors: MachineImportRowError[] = [];
    const typeKey = normalizeName(row.machineTypeName);
    const positionKey = normalizeName(row.positionName);
    const existingType = typeByName.get(typeKey) ?? null;
    const existingPosition = positionByName.get(positionKey) ?? null;

    if (!row.positionName) {
      errors.push({
        field: "position",
        code: "REQUIRED",
        message: "POSITION wajib diisi.",
      });
    } else if (row.positionName.length > 120) {
      errors.push({
        field: "position",
        code: "TOO_LONG",
        message: "POSITION maksimal 120 karakter.",
      });
    }

    if (!row.machineTypeName) {
      errors.push({
        field: "machineType",
        code: "REQUIRED",
        message: "MACHINE TYPE wajib diisi.",
      });
    } else if (row.machineTypeName.length > 160) {
      errors.push({
        field: "machineType",
        code: "TOO_LONG",
        message: "MACHINE TYPE maksimal 160 karakter.",
      });
    }

    if (!Number.isInteger(row.totalUnits) || row.totalUnits <= 0) {
      errors.push({
        field: "totalUnits",
        code: "INVALID_QTY",
        message: "TOTAL QTY harus berupa angka lebih dari 0.",
      });
    } else if (row.totalUnits > MAX_UNITS_PER_ROW) {
      errors.push({
        field: "totalUnits",
        code: "QTY_TOO_LARGE",
        message: `TOTAL QTY maksimal ${MAX_UNITS_PER_ROW} unit per baris.`,
      });
    }

    const typeCode =
      existingType?.kodeType ??
      (() => {
        const cacheKey = `type:${typeKey}`;
        const cached = previewCodes.get(cacheKey);

        if (cached) {
          return cached;
        }

        const code = buildUniqueCode(row.machineTypeName, typeCodes);
        previewCodes.set(cacheKey, code);
        return code;
      })();

    const positionCode =
      existingPosition?.kodePosition ??
      (() => {
        const cacheKey = `position:${positionKey}`;
        const cached = previewCodes.get(cacheKey);

        if (cached) {
          return cached;
        }

        const code = buildUniqueCode(row.positionName, positionCodes);
        previewCodes.set(cacheKey, code);
        return code;
      })();

    const existingUnits =
      existingType && existingPosition
        ? (unitCounts.get(`${existingType.id}:${existingPosition.id}`) ?? 0)
        : 0;
    const remainingUnits = Math.max(0, row.totalUnits - existingUnits);

    return {
      ...row,
      machineTypeId: existingType?.id ?? null,
      positionId: existingPosition?.id ?? null,
      existingUnits,
      remainingUnits,
      barcodePrefix: `${typeCode}-${positionCode}`,
      status: "valid",
      errors,
    };
  });

  for (const row of rows) {
    if (row.errors.length > 0) {
      row.status = "invalid";
      continue;
    }

    row.status = row.remainingUnits === 0 ? "duplicate" : "valid";
  }

  return {
    sheetName: worksheet.name,
    headerRow,
    totalRows: rows.length,
    totalUnits: rows.reduce((sum, row) => sum + row.totalUnits, 0),
    validCount: rows.filter((row) => row.status === "valid").length,
    invalidCount: rows.filter((row) => row.status === "invalid").length,
    duplicateCount: rows.filter((row) => row.status === "duplicate").length,
    rows,
  };
}

export function toMachineImportPreviewRow(row: MachineImportRow) {
  return {
    // Satu baris Excel bisa memuat dua blok (kiri/kanan) sehingga
    // `rowNumber` saja tidak unik untuk key daftar di mobile.
    rowKey: `${row.rowNumber}-${row.block}`,
    rowNumber: row.rowNumber,
    positionName: row.positionName,
    machineTypeName: row.machineTypeName,
    totalUnits: row.totalUnits,
    existingUnits: row.existingUnits,
    remainingUnits: row.remainingUnits,
    barcodePrefix: row.barcodePrefix,
    remark: row.remark,
    status: row.status,
    errors: row.errors,
  };
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }

  return result;
}

export type MachineImportResult = {
  importedUnits: number;
  skippedUnits: number;
  typesCreated: number;
  positionsCreated: number;
  machines: { id: number; barcodeCode: string }[];
};

/**
 * Mengimpor baris terpilih. Tipe/posisi yang belum ada dibuat otomatis dengan
 * kode unik, lalu unit mesin dibuat 1..TOTAL QTY dengan kode QR `TYPE-POS-NO`.
 * Unit yang sudah ada dilewati sehingga import aman diulang.
 */
export async function confirmMachineImport(
  buffer: Buffer,
  selectedRowNumbers: number[],
): Promise<MachineImportResult> {
  const parsed = await parseMachineImport(buffer);
  const rowsByNumber = new Map<number, MachineImportRow[]>();

  for (const row of parsed.rows) {
    const list = rowsByNumber.get(row.rowNumber) ?? [];
    list.push(row);
    rowsByNumber.set(row.rowNumber, list);
  }

  const missing = selectedRowNumbers.filter(
    (rowNumber) => !rowsByNumber.has(rowNumber),
  );

  if (missing.length > 0) {
    throw new ApiError(
      400,
      "INVALID_ROW_SELECTION",
      "Beberapa baris yang dipilih tidak ditemukan di file Excel.",
      { rowNumbers: missing },
    );
  }

  // Satu baris Excel bisa berisi dua blok mesin, jadi satu nomor baris dapat
  // menghasilkan lebih dari satu entri impor.
  const selectedRows = selectedRowNumbers.flatMap(
    (rowNumber) => rowsByNumber.get(rowNumber) ?? [],
  );

  const invalidRows = selectedRows.filter((row) => row.status === "invalid");

  if (invalidRows.length > 0) {
    throw new ApiError(
      400,
      "IMPORT_VALIDATION_ERROR",
      "Beberapa baris yang dipilih tidak valid.",
      invalidRows.map((row) => ({
        rowNumber: row.rowNumber,
        machineTypeName: row.machineTypeName,
        errors: row.errors,
      })),
    );
  }

  const importableRows = selectedRows.filter(
    (row) => row.status === "valid" && row.remainingUnits > 0,
  );

  if (importableRows.length === 0) {
    return {
      importedUnits: 0,
      skippedUnits: selectedRows.reduce(
        (sum, row) => sum + row.remainingUnits,
        0,
      ),
      typesCreated: 0,
      positionsCreated: 0,
      machines: [],
    };
  }

  return db.transaction(async (tx) => {
    const [typeRows, positionRows, existingMachineRows] = await Promise.all([
      tx
        .select({
          id: machineTypes.id,
          kodeType: machineTypes.kodeType,
          namaType: machineTypes.namaType,
        })
        .from(machineTypes),
      tx
        .select({
          id: machinePositions.id,
          kodePosition: machinePositions.kodePosition,
          namaPosition: machinePositions.namaPosition,
        })
        .from(machinePositions),
      tx
        .select({
          machineTypeId: machines.machineTypeId,
          positionId: machines.positionId,
          noMesin: machines.noMesin,
        })
        .from(machines),
    ]);

    const typeByName = new Map(
      typeRows.map((row) => [
        normalizeName(row.namaType),
        { id: row.id, kodeType: row.kodeType, namaType: row.namaType },
      ]),
    );
    const positionByName = new Map(
      positionRows.map((row) => [
        normalizeName(row.namaPosition),
        {
          id: row.id,
          kodePosition: row.kodePosition,
          namaPosition: row.namaPosition,
        },
      ]),
    );
    const typeCodes = new Set(typeRows.map((row) => row.kodeType));
    const positionCodes = new Set(positionRows.map((row) => row.kodePosition));
    const existingUnits = new Map<string, Set<number>>();

    for (const row of existingMachineRows) {
      if (row.machineTypeId === null || row.positionId === null) {
        continue;
      }

      if (row.noMesin === null) {
        continue;
      }

      const key = `${row.machineTypeId}:${row.positionId}`;
      const set = existingUnits.get(key) ?? new Set<number>();
      set.add(row.noMesin);
      existingUnits.set(key, set);
    }

    let typesCreated = 0;
    let positionsCreated = 0;
    const insertValues: (typeof machines.$inferInsert)[] = [];

    for (const row of importableRows) {
      let type = typeByName.get(normalizeName(row.machineTypeName));

      if (!type) {
        const kodeType = buildUniqueCode(row.machineTypeName, typeCodes);
        const [inserted] = await tx
          .insert(machineTypes)
          .values({
            kodeType,
            namaType: row.machineTypeName.slice(0, 160),
          })
          .$returningId();

        type = {
          id: inserted.id,
          kodeType,
          namaType: row.machineTypeName.slice(0, 160),
        };
        typeByName.set(normalizeName(row.machineTypeName), type);
        typesCreated += 1;
      }

      let position = positionByName.get(normalizeName(row.positionName));

      if (!position) {
        const kodePosition = buildUniqueCode(
          row.positionName,
          positionCodes,
        );
        const [inserted] = await tx
          .insert(machinePositions)
          .values({
            kodePosition,
            namaPosition: row.positionName.slice(0, 120),
          })
          .$returningId();

        position = {
          id: inserted.id,
          kodePosition,
          namaPosition: row.positionName.slice(0, 120),
        };
        positionByName.set(normalizeName(row.positionName), position);
        positionsCreated += 1;
      }

      const unitKey = `${type.id}:${position.id}`;
      const usedUnits = existingUnits.get(unitKey) ?? new Set<number>();
      const namaMesin = row.machineTypeName.slice(0, 100);

      for (let noMesin = 1; noMesin <= row.totalUnits; noMesin += 1) {
        if (usedUnits.has(noMesin)) {
          continue;
        }

        const barcodeCode = formatBarcodeCode(
          type.kodeType,
          position.kodePosition,
          noMesin,
        );

        insertValues.push({
          kodeMesin: barcodeCode,
          namaMesin,
          machineTypeId: type.id,
          positionId: position.id,
          noMesin,
          barcodeCode,
          status: "normal",
        });
        usedUnits.add(noMesin);
      }

      existingUnits.set(unitKey, usedUnits);
    }

    for (const batch of chunk(insertValues, 200)) {
      await tx.insert(machines).values(batch);
    }

    return {
      importedUnits: insertValues.length,
      skippedUnits: importableRows.reduce(
        (sum, row) => sum + row.existingUnits,
        0,
      ),
      typesCreated,
      positionsCreated,
      machines: insertValues
        .slice(0, 20)
        .map((row) => ({
          id: 0,
          barcodeCode: row.barcodeCode ?? "",
        })),
    };
  });
}

/** Memastikan tipe/posisi tertentu ada; dipakai form mesin manual. */
export async function ensureMachineTypeExists(
  id: number | null | undefined,
): Promise<void> {
  if (id === null || id === undefined) {
    return;
  }

  const [row] = await db
    .select({ id: machineTypes.id })
    .from(machineTypes)
    .where(eq(machineTypes.id, id))
    .limit(1);

  if (!row) {
    throw new ApiError(
      400,
      "INVALID_MACHINE_TYPE",
      "Tipe mesin yang dipilih tidak ditemukan.",
    );
  }
}

export async function ensureMachinePositionExists(
  id: number | null | undefined,
): Promise<void> {
  if (id === null || id === undefined) {
    return;
  }

  const [row] = await db
    .select({ id: machinePositions.id })
    .from(machinePositions)
    .where(eq(machinePositions.id, id))
    .limit(1);

  if (!row) {
    throw new ApiError(
      400,
      "INVALID_MACHINE_POSITION",
      "Posisi mesin yang dipilih tidak ditemukan.",
    );
  }
}

export { buildCodeBase };
