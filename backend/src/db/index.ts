import { config } from "dotenv";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "./schema";

// Script CLI (seed, dll.) berjalan di luar Next.js sehingga env perlu dimuat
// manual. Saat dipakai di dalam Next.js, nilai process.env sudah tersedia dan
// dotenv tidak akan menimpanya.
config({ path: ".env.local", quiet: true });
config({ quiet: true });

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL belum diset. Salin .env.example menjadi .env.local lalu sesuaikan nilainya.",
  );
}

type GlobalWithPool = typeof globalThis & {
  __tswMysqlPool?: mysql.Pool;
};

const globalForDb = globalThis as GlobalWithPool;

// Pool di-cache pada globalThis agar hot-reload Next.js tidak membuat
// koneksi baru terus-menerus (mencegah kebocoran koneksi di XAMPP).
const pool =
  globalForDb.__tswMysqlPool ??
  mysql.createPool({
    uri: databaseUrl,
    waitForConnections: true,
    connectionLimit: 10,
    maxIdle: 10,
    idleTimeout: 60_000,
    queueLimit: 0,
    charset: "utf8mb4",
    // Simpan dan baca DATETIME/TIMESTAMP sebagai UTC. Konversi ke
    // Asia/Jakarta dilakukan di lapisan aplikasi.
    timezone: "Z",
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__tswMysqlPool = pool;
}

export const db = drizzle(pool, { schema, mode: "default" });
export { pool };
