import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Drizzle Kit berjalan di luar Next.js, jadi env perlu dimuat manual.
// Urutan: .env.local (prioritas) lalu .env sebagai fallback.
config({ path: ".env.local", quiet: true });
config({ quiet: true });

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL belum diset. Salin .env.example menjadi .env.local lalu sesuaikan nilainya.",
  );
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    url: databaseUrl,
  },
  verbose: true,
  strict: true,
});
