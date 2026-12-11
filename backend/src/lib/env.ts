import { config } from "dotenv";
import { z } from "zod";

// Next.js sudah memuat .env.local, tetapi pemanggilan ini menjaga agar modul
// yang dijalankan di luar Next.js (mis. script CLI) tetap mendapat env yang sama.
config({ path: ".env.local", quiet: true });
config({ quiet: true });

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL wajib diisi."),
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET minimal 32 karakter agar aman."),
  UPLOAD_DIR: z
    .string()
    .trim()
    .min(1, "UPLOAD_DIR tidak boleh kosong.")
    .default("storage/uploads"),
  FILE_BASE_URL: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || /^https?:\/\/[^\s]+$/i.test(value),
      "FILE_BASE_URL harus berupa URL http(s) yang valid.",
    ),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const detail = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");

  throw new Error(`Konfigurasi environment tidak valid: ${detail}`);
}

export const env = parsed.data;
