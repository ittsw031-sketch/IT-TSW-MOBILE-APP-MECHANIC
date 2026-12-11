import ExcelJS from "exceljs";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { divisions, users } from "@/db/schema";
import type { UserRole } from "./auth";
import { ApiError } from "./http";

/**
 * Parser import karyawan dari file Excel (.xlsx).
 *
 * Kolom yang didukung (header dicocokkan tanpa peduli huruf besar/kecil,
 * spasi, dan garis bawah):
 *   nomor_karyawan | nama | divisi | role (opsional) | password (opsional)
 *
 * Bila password kosong, password default memakai nomor karyawan.
 * Divisi yang tidak terdaftar membuat baris invalid (tidak otomatis dibuat).
 */

export type ImportRowError = {
  field: string;
  code: string;
  message: string;
};

export type ImportRowStatus = "valid" | "invalid" | "duplicate";

export type ImportRow = {
  rowNumber: number;
  nomorKaryawan: string;
  nama: string;
  divisi: string;
  divisionId: number | null;
  role: string;
  roleValue: UserRole | null;
  password: string | null;
  useDefaultPassword: boolean;
  status: ImportRowStatus;
  errors: ImportRowError[];
};

export type ParsedUserImport = {
  sheetName: string;
  headerRow: number;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  rows: ImportRow[];
};

type HeaderField = "nomorKaryawan" | "nama" | "divisi" | "role" | "password";

type HeaderMap = Partial<Record<HeaderField, number>>;

const HEADER_ALIASES: Record<string, HeaderField> = {
  nomorkaryawan: "nomorKaryawan",
  nomorpegawai: "nomorKaryawan",
  nama: "nama",
  namakaryawan: "nama",
  namamekanik: "nama",
  divisi: "divisi",
  divisipengawai: "divisi",
  divisipegawai: "divisi",
  namadivisi: "divisi",
  role: "role",
  peran: "role",
  password: "password",
  katasandi: "password",
};

const REQUIRED_HEADERS: HeaderField[] = ["nomorKaryawan", "nama", "divisi"];

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function cellText(row: ExcelJS.Row, column: number | undefined): string {
  if (!column) {
    return "";
  }

  return (row.getCell(column).text ?? "").trim();
}

function detectHeader(worksheet: ExcelJS.Worksheet): {
  headerRow: number;
  map: Required<Pick<HeaderMap, "nomorKaryawan" | "nama" | "divisi">> &
    Omit<HeaderMap, "nomorKaryawan" | "nama" | "divisi">;
} {
  const maxScan = Math.min(worksheet.rowCount, 10);

  for (let rowNumber = 1; rowNumber <= maxScan; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const map: HeaderMap = {};

    row.eachCell({ includeEmpty: false }, (cell, columnNumber) => {
      const field = HEADER_ALIASES[normalizeHeader(cell.text ?? "")];

      if (field && map[field] === undefined) {
        map[field] = columnNumber;
      }
    });

    if (
      map.nomorKaryawan !== undefined &&
      map.nama !== undefined &&
      map.divisi !== undefined
    ) {
      return {
        headerRow: rowNumber,
        map: {
          ...map,
          nomorKaryawan: map.nomorKaryawan,
          nama: map.nama,
          divisi: map.divisi,
        },
      };
    }
  }

  throw new ApiError(
    400,
    "INVALID_EXCEL_HEADER",
    "Header Excel tidak ditemukan. Gunakan kolom: nomor_karyawan, nama, divisi, role (opsional), password (opsional).",
    {
      required: REQUIRED_HEADERS.map((field) => field),
      optional: ["role", "password"],
    },
  );
}

async function loadWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();

  try {
    // ExcelJS mendeklarasikan `Buffer` sendiri sebagai turunan ArrayBuffer,
    // sehingga Buffer Node perlu di-cast. Saat runtime isinya tetap Buffer
    // yang didukung JSZip.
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

function parseRowValues(
  row: ExcelJS.Row,
  map: HeaderMap,
): {
  nomorKaryawan: string;
  nama: string;
  divisi: string;
  role: string;
  password: string;
} {
  return {
    nomorKaryawan: cellText(row, map.nomorKaryawan),
    nama: cellText(row, map.nama),
    divisi: cellText(row, map.divisi),
    role: cellText(row, map.role),
    password: cellText(row, map.password),
  };
}

/**
 * Membaca file Excel dan mengembalikan seluruh baris beserta status validasi.
 * Tidak menulis apa pun ke database.
 */
export async function parseUserImport(
  buffer: Buffer,
): Promise<ParsedUserImport> {
  const workbook = await loadWorkbook(buffer);
  const worksheet = workbook.worksheets[0];

  if (!worksheet) {
    throw new ApiError(
      400,
      "INVALID_EXCEL_FILE",
      "File Excel tidak memiliki worksheet.",
    );
  }

  const { headerRow, map } = detectHeader(worksheet);

  const divisionRows = await db
    .select({ id: divisions.id, namaDivisi: divisions.namaDivisi })
    .from(divisions);

  const divisionByName = new Map<string, number>();

  for (const division of divisionRows) {
    divisionByName.set(normalizeName(division.namaDivisi), division.id);
  }

  const rows: ImportRow[] = [];
  const seenInFile = new Set<string>();

  for (
    let rowNumber = headerRow + 1;
    rowNumber <= worksheet.rowCount;
    rowNumber += 1
  ) {
    const row = worksheet.getRow(rowNumber);
    const values = parseRowValues(row, map);

    if (
      !values.nomorKaryawan &&
      !values.nama &&
      !values.divisi &&
      !values.role &&
      !values.password
    ) {
      continue;
    }

    const errors: ImportRowError[] = [];
    const nomorKaryawan = values.nomorKaryawan;
    const nama = values.nama;
    const divisi = values.divisi;
    const roleRaw = values.role.toLowerCase();
    const password = values.password;
    const divisionId =
      divisi.length > 0
        ? (divisionByName.get(normalizeName(divisi)) ?? null)
        : null;

    if (!nomorKaryawan) {
      errors.push({
        field: "nomorKaryawan",
        code: "REQUIRED",
        message: "Nomor karyawan wajib diisi.",
      });
    } else if (nomorKaryawan.length > 50) {
      errors.push({
        field: "nomorKaryawan",
        code: "TOO_LONG",
        message: "Nomor karyawan maksimal 50 karakter.",
      });
    }

    if (!nama) {
      errors.push({
        field: "nama",
        code: "REQUIRED",
        message: "Nama wajib diisi.",
      });
    } else if (nama.length > 100) {
      errors.push({
        field: "nama",
        code: "TOO_LONG",
        message: "Nama maksimal 100 karakter.",
      });
    }

    if (!divisi) {
      errors.push({
        field: "divisi",
        code: "REQUIRED",
        message: "Divisi wajib diisi.",
      });
    } else if (divisionId === null) {
      errors.push({
        field: "divisi",
        code: "DIVISION_NOT_FOUND",
        message: `Divisi "${divisi}" tidak ditemukan. Tambahkan divisi terlebih dahulu.`,
      });
    }

    const roleValue: UserRole | null =
      roleRaw === "admin" || roleRaw === "mekanik" ? roleRaw : null;

    if (roleRaw && roleValue === null) {
      errors.push({
        field: "role",
        code: "INVALID_ROLE",
        message: "Role harus admin atau mekanik.",
      });
    }

    if (password && password.length < 6) {
      errors.push({
        field: "password",
        code: "PASSWORD_TOO_SHORT",
        message: "Password minimal 6 karakter.",
      });
    } else if (password.length > 200) {
      errors.push({
        field: "password",
        code: "PASSWORD_TOO_LONG",
        message: "Password maksimal 200 karakter.",
      });
    }

    if (nomorKaryawan) {
      const key = nomorKaryawan.toUpperCase();

      if (seenInFile.has(key)) {
        errors.push({
          field: "nomorKaryawan",
          code: "DUPLICATE_IN_FILE",
          message: "Nomor karyawan duplikat di dalam file Excel.",
        });
      }

      seenInFile.add(key);
    }

    rows.push({
      rowNumber,
      nomorKaryawan,
      nama,
      divisi,
      divisionId,
      role: roleRaw || "mekanik",
      roleValue,
      password: password || null,
      useDefaultPassword: !password,
      status: "valid",
      errors,
    });
  }

  const nomorList = rows
    .map((row) => row.nomorKaryawan)
    .filter((value) => value.length > 0);

  if (nomorList.length > 0) {
    const existingRows = await db
      .select({ nomorKaryawan: users.nomorKaryawan })
      .from(users)
      .where(inArray(users.nomorKaryawan, nomorList));

    const existing = new Set(
      existingRows.map((row) => row.nomorKaryawan.toUpperCase()),
    );

    for (const row of rows) {
      if (row.nomorKaryawan && existing.has(row.nomorKaryawan.toUpperCase())) {
        row.errors.push({
          field: "nomorKaryawan",
          code: "DUPLICATE_IN_DATABASE",
          message: "Nomor karyawan sudah terdaftar.",
        });
      }
    }
  }

  for (const row of rows) {
    if (row.errors.length === 0) {
      row.status = "valid";
      continue;
    }

    const onlyDuplicates = row.errors.every(
      (error) =>
        error.code === "DUPLICATE_IN_FILE" ||
        error.code === "DUPLICATE_IN_DATABASE",
    );

    row.status = onlyDuplicates ? "duplicate" : "invalid";
  }

  return {
    sheetName: worksheet.name,
    headerRow,
    totalRows: rows.length,
    validCount: rows.filter((row) => row.status === "valid").length,
    invalidCount: rows.filter((row) => row.status === "invalid").length,
    duplicateCount: rows.filter((row) => row.status === "duplicate").length,
    rows,
  };
}

/**
 * Bentuk baris yang aman ditampilkan ke client. Password dari file tidak
 * dikembalikan; client hanya perlu tahu apakah password default akan dipakai.
 */
export function toImportPreviewRow(row: ImportRow) {
  return {
    rowNumber: row.rowNumber,
    nomorKaryawan: row.nomorKaryawan,
    nama: row.nama,
    divisi: row.divisi,
    divisionId: row.divisionId,
    role: row.role,
    useDefaultPassword: row.useDefaultPassword,
    status: row.status,
    errors: row.errors,
  };
}

export type ImportFile = {
  fileName: string;
  buffer: Buffer;
};

function isUploadedFile(value: FormDataEntryValue | null): value is File {
  return (
    typeof value !== "string" &&
    value !== null &&
    typeof value.arrayBuffer === "function"
  );
}

export async function readFormData(request: Request): Promise<FormData> {
  try {
    return await request.formData();
  } catch {
    throw new ApiError(
      400,
      "INVALID_FORM_DATA",
      "Body request harus berupa multipart/form-data dengan file Excel.",
    );
  }
}

export async function readExcelFile(form: FormData): Promise<ImportFile> {
  const entry = form.get("file");

  if (!isUploadedFile(entry)) {
    throw new ApiError(
      400,
      "INVALID_FILE",
      "File Excel wajib diunggah pada field 'file'.",
    );
  }

  const fileName = entry.name || "upload.xlsx";

  if (!/\.xlsx$/i.test(fileName)) {
    throw new ApiError(
      400,
      "INVALID_FILE",
      "File harus berformat .xlsx.",
    );
  }

  if (entry.size === 0) {
    throw new ApiError(400, "INVALID_FILE", "File Excel kosong.");
  }

  if (entry.size > MAX_FILE_SIZE) {
    throw new ApiError(
      400,
      "FILE_TOO_LARGE",
      "Ukuran file Excel maksimal 10 MB.",
    );
  }

  return {
    fileName,
    buffer: Buffer.from(await entry.arrayBuffer()),
  };
}

/**
 * Menerima daftar baris terpilih dalam bentuk JSON array (`[2,3,5]`) atau
 * daftar dipisah koma (`2,3,5`). Nilai duplikat dibuang.
 */
export function readSelectedRowNumbers(
  raw: FormDataEntryValue | null,
): number[] {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new ApiError(
      400,
      "INVALID_ROW_SELECTION",
      "Field 'rowNumbers' wajib diisi dengan daftar nomor baris yang dipilih.",
    );
  }

  const text = raw.trim();
  let values: unknown;

  if (text.startsWith("[")) {
    try {
      values = JSON.parse(text);
    } catch {
      throw new ApiError(
        400,
        "INVALID_ROW_SELECTION",
        "Format 'rowNumbers' tidak valid. Gunakan JSON array atau daftar dipisah koma.",
      );
    }
  } else {
    values = text.split(",").map((item) => item.trim());
  }

  if (!Array.isArray(values) || values.length === 0) {
    throw new ApiError(
      400,
      "INVALID_ROW_SELECTION",
      "Minimal satu baris harus dipilih.",
    );
  }

  const numbers: number[] = [];

  for (const value of values) {
    const parsed =
      typeof value === "number"
        ? value
        : typeof value === "string" && /^\d+$/.test(value.trim())
          ? Number(value.trim())
          : Number.NaN;

    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new ApiError(
        400,
        "INVALID_ROW_SELECTION",
        "Nomor baris yang dipilih tidak valid.",
      );
    }

    numbers.push(parsed);
  }

  return [...new Set(numbers)];
}
