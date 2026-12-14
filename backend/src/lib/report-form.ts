import { z } from "zod";
import { ApiError } from "./http";
import type { PhotoInputSource } from "./storage";

/**
 * Parser `multipart/form-data` untuk laporan kerja.
 *
 * Field teks yang tidak dikirim akan bernilai `undefined` (berguna untuk
 * update parsial), sedangkan file foto dibaca terpisah pada field
 * `photoBefore` dan `photoAfter`.
 */

const reportStatusSchema = z.enum(["in_progress", "selesai"], {
  error: "Status laporan tidak valid.",
});

const photoSourceSchema = z.enum(["camera", "gallery"], {
  error: "Sumber foto tidak valid.",
});

const dateTimeSchema = z
  .string({ error: "Waktu tidak valid." })
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Waktu harus berupa tanggal ISO 8601 yang valid.",
  });

const coordinateSchema = (min: number, max: number, label: string) =>
  z.coerce
    .number({ error: `${label} tidak valid.` })
    .refine((value) => Number.isFinite(value), {
      message: `${label} tidak valid.`,
    })
    .refine((value) => value >= min && value <= max, {
      message: `${label} harus di antara ${min} dan ${max}.`,
    });

const reportFormSchema = z.object({
  machineId: z.coerce
    .number({ error: "Mesin tidak valid." })
    .int("Mesin tidak valid.")
    .positive("Mesin tidak valid.")
    .optional(),
  scanId: z.coerce
    .number({ error: "Sesi scan tidak valid." })
    .int("Sesi scan tidak valid.")
    .positive("Sesi scan tidak valid.")
    .optional(),
  kerusakan: z
    .string({ error: "Kerusakan wajib diisi." })
    .trim()
    .min(1, "Kerusakan wajib diisi.")
    .max(5000, "Kerusakan maksimal 5000 karakter.")
    .optional(),
  namaPelapor: z
    .string({ error: "Nama pelapor wajib diisi." })
    .trim()
    .min(1, "Nama pelapor wajib diisi.")
    .max(100, "Nama pelapor maksimal 100 karakter.")
    .optional(),
  keteranganTambahan: z
    .string({ error: "Keterangan tambahan harus berupa teks." })
    .trim()
    .max(5000, "Keterangan tambahan maksimal 5000 karakter.")
    .nullable()
    .optional(),
  startTime: dateTimeSchema.optional(),
  finishTime: dateTimeSchema.optional(),
  latitude: coordinateSchema(-90, 90, "Latitude").optional(),
  longitude: coordinateSchema(-180, 180, "Longitude").optional(),
  status: reportStatusSchema.optional(),
  photoBeforeSource: photoSourceSchema.optional(),
  photoAfterSource: photoSourceSchema.optional(),
});

export type ParsedReportForm = {
  machineId?: number;
  scanId?: number;
  kerusakan?: string;
  namaPelapor?: string;
  keteranganTambahan?: string | null;
  startTime?: Date;
  finishTime?: Date;
  latitude?: number;
  longitude?: number;
  status?: "in_progress" | "selesai";
  photoBeforeSource?: PhotoInputSource;
  photoAfterSource?: PhotoInputSource;
  photoBefore: File | null;
  photoAfter: File | null;
};

function textField(form: FormData, key: string): string | undefined {
  const value = form.get(key);

  if (value === null) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new ApiError(
      400,
      "INVALID_FORM_DATA",
      `Field '${key}' harus berupa teks.`,
    );
  }

  return value.trim().length === 0 ? undefined : value;
}

function photoField(form: FormData, key: string): File | null {
  const value = form.get(key);

  if (value === null) {
    return null;
  }

  if (typeof value === "string" || typeof value.arrayBuffer !== "function") {
    throw new ApiError(
      400,
      "INVALID_PHOTO",
      `Field '${key}' harus berupa file foto.`,
    );
  }

  if (value.size === 0) {
    throw new ApiError(400, "INVALID_PHOTO", `Field '${key}' berisi file kosong.`);
  }

  return value;
}

export async function readReportForm(request: Request): Promise<FormData> {
  try {
    return await request.formData();
  } catch {
    throw new ApiError(
      400,
      "INVALID_FORM_DATA",
      "Body request harus berupa multipart/form-data.",
    );
  }
}

/**
 * Membaca dan memvalidasi isi form. Melempar ZodError bila nilai tidak valid
 * sehingga `apiRoute` mengubahnya menjadi response 400 yang seragam.
 */
export function parseReportForm(form: FormData): ParsedReportForm {
  const hasKeterangan = form.has("keteranganTambahan");
  const keterangan = textField(form, "keteranganTambahan");
  const raw = {
    machineId: textField(form, "machineId"),
    scanId: textField(form, "scanId"),
    kerusakan: textField(form, "kerusakan"),
    namaPelapor: textField(form, "namaPelapor"),
    // Field yang dikirim kosong berarti menghapus keterangan tambahan.
    keteranganTambahan: hasKeterangan ? (keterangan?.trim() ?? null) : undefined,
    startTime: textField(form, "startTime"),
    finishTime: textField(form, "finishTime"),
    latitude: textField(form, "latitude"),
    longitude: textField(form, "longitude"),
    status: textField(form, "status"),
    photoBeforeSource: textField(form, "photoBeforeSource"),
    photoAfterSource: textField(form, "photoAfterSource"),
  };

  // Field kosong dianggap tidak dikirim agar update parsial tidak
  // menimpa nilai lama dengan string kosong.
  const payload = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== undefined),
  );

  const parsed = reportFormSchema.parse(payload);

  return {
    ...parsed,
    startTime: parsed.startTime ? new Date(parsed.startTime) : undefined,
    finishTime: parsed.finishTime ? new Date(parsed.finishTime) : undefined,
    photoBefore: photoField(form, "photoBefore"),
    photoAfter: photoField(form, "photoAfter"),
  };
}
