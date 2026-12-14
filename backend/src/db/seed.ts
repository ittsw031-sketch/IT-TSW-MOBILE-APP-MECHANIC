import bcrypt from "bcryptjs";
import { count, eq } from "drizzle-orm";
import { db, pool } from "./index";
import {
  divisions,
  machinePositions,
  machines,
  machineTypes,
  users,
  workReports,
} from "./schema";
import { formatBarcodeCode } from "../lib/barcode";

/**
 * Seed idempotent untuk `tsw_database_mekanik`.
 * - Divisi/user/mesin hanya ditambahkan bila belum ada (data yang sudah
 *   diubah admin tidak ditimpa).
 * - Laporan contoh hanya dibuat bila tabel work_reports masih kosong.
 *
 * Jalankan: npm run db:seed
 */

const divisionSeeds = [
  {
    namaDivisi: "Produksi",
    keterangan: "Divisi produksi dan pengoperasian mesin produksi",
  },
  {
    namaDivisi: "Maintenance",
    keterangan: "Divisi perawatan dan perbaikan mesin",
  },
  {
    namaDivisi: "Utility",
    keterangan: "Divisi utilitas dan fasilitas pendukung",
  },
];

type UserSeed = {
  nomorKaryawan: string;
  nama: string;
  password: string;
  role: "admin" | "mekanik";
  divisi: string | null;
  allowGalleryUpload: boolean;
  allowLocationTracking: boolean;
};

const userSeeds: UserSeed[] = [
  {
    nomorKaryawan: "ADM001",
    nama: "Admin Mekanik",
    password: "Admin123!",
    role: "admin",
    divisi: null,
    allowGalleryUpload: true,
    allowLocationTracking: true,
  },
  {
    nomorKaryawan: "MKN001",
    nama: "Budi Santoso",
    password: "Mekanik123!",
    role: "mekanik",
    divisi: "Maintenance",
    allowGalleryUpload: false,
    allowLocationTracking: true,
  },
  {
    nomorKaryawan: "MKN002",
    nama: "Siti Aminah",
    password: "Mekanik123!",
    role: "mekanik",
    divisi: "Produksi",
    allowGalleryUpload: true,
    allowLocationTracking: true,
  },
  {
    nomorKaryawan: "MKN003",
    nama: "Agus Pratama",
    password: "Mekanik123!",
    role: "mekanik",
    divisi: "Utility",
    allowGalleryUpload: false,
    allowLocationTracking: false,
  },
];

const machineSeeds = [
  {
    kodeMesin: "MCH-001",
    namaMesin: "Mesin Bubut CNC",
    divisi: "Produksi",
    merkTipe: "Mazak Quick Turn 200",
    status: "normal" as const,
    type: "MESIN BUBUT CNC",
    typeCode: "MBC",
    position: "PRODUKSI",
    positionCode: "PROD",
    noMesin: 1,
  },
  {
    kodeMesin: "MCH-002",
    namaMesin: "Mesin Milling",
    divisi: "Produksi",
    merkTipe: "Haas VF-2",
    status: "normal" as const,
    type: "MESIN MILLING",
    typeCode: "MM",
    position: "PRODUKSI",
    positionCode: "PROD",
    noMesin: 2,
  },
  {
    kodeMesin: "MCH-003",
    namaMesin: "Kompresor Udara",
    divisi: "Utility",
    merkTipe: "Atlas Copco GA 30",
    status: "maintenance" as const,
    type: "KOMPRESOR UDARA",
    typeCode: "KU",
    position: "UTILITY",
    positionCode: "UTIL",
    noMesin: 1,
  },
  {
    kodeMesin: "MCH-004",
    namaMesin: "Genset 250 kVA",
    divisi: "Utility",
    merkTipe: "Cummins C250 D5",
    status: "normal" as const,
    type: "GENSET",
    typeCode: "GENS",
    position: "UTILITY",
    positionCode: "UTIL",
    noMesin: 2,
  },
  {
    kodeMesin: "MCH-005",
    namaMesin: "Konveyor Line 2",
    divisi: "Produksi",
    merkTipe: "Bando",
    status: "rusak" as const,
    type: "KONVEYOR",
    typeCode: "KONV",
    position: "PRODUKSI",
    positionCode: "PROD",
    noMesin: 3,
  },
  {
    kodeMesin: "MCH-006",
    namaMesin: "Forklift",
    divisi: "Maintenance",
    merkTipe: "Toyota 8FD25",
    status: "normal" as const,
    type: "FORKLIFT",
    typeCode: "FORK",
    position: "MAINTENANCE",
    positionCode: "MAIN",
    noMesin: 1,
  },
];

const kerusakanSamples = [
  "Bearing poros utama aus dan menimbulkan getaran saat mesin beroperasi",
  "Kebocoran oli pada sistem hidrolik area silinder",
  "Motor listrik overheating setelah pemakaian kontinu",
  "Sabuk transmisi kendor dan berdecit saat putaran tinggi",
  "Panel kontrol menampilkan error E-04, sensor suhu tidak terbaca",
  "Konveyor macet akibat material tertinggal di roller",
];

const pelaporSamples = [
  "Dedi Kurniawan",
  "Rina Marlina",
  "Hendra Wijaya",
  "Fajar Nugroho",
];

const keteranganSamples = [
  "Pengecekan dan penggantian komponen selesai, mesin diuji normal kembali.",
  "Perbaikan selesai, diberikan pelumasan ulang dan pembersihan area kerja.",
  "Komponen diganti dengan spare part baru, hasil uji coba sesuai standar.",
  "Dilakukan penyetelan ulang dan pengencangan, operasional kembali normal.",
];

// Generator acak sederhana agar data contoh stabil setiap kali dijalankan.
let rngState = 20261211;
function random(): number {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}

function formatWib(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

async function seedDivisions() {
  const ids = new Map<string, number>();
  let inserted = 0;

  for (const item of divisionSeeds) {
    const [existing] = await db
      .select({ id: divisions.id })
      .from(divisions)
      .where(eq(divisions.namaDivisi, item.namaDivisi))
      .limit(1);

    if (existing) {
      ids.set(item.namaDivisi, existing.id);
      continue;
    }

    const [row] = await db.insert(divisions).values(item).$returningId();
    ids.set(item.namaDivisi, row.id);
    inserted += 1;
  }

  return { ids, inserted };
}

async function seedUsers(divisionIds: Map<string, number>) {
  const insertedCredentials: { nomorKaryawan: string; password: string }[] = [];
  let skipped = 0;

  for (const item of userSeeds) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.nomorKaryawan, item.nomorKaryawan))
      .limit(1);

    if (existing) {
      skipped += 1;
      continue;
    }

    await db.insert(users).values({
      nomorKaryawan: item.nomorKaryawan,
      nama: item.nama,
      passwordHash: await bcrypt.hash(item.password, 10),
      role: item.role,
      divisionId: item.divisi ? (divisionIds.get(item.divisi) ?? null) : null,
      allowGalleryUpload: item.allowGalleryUpload,
      allowLocationTracking: item.allowLocationTracking,
    });

    insertedCredentials.push({
      nomorKaryawan: item.nomorKaryawan,
      password: item.password,
    });
  }

  return { insertedCredentials, skipped };
}

async function seedMachines(divisionIds: Map<string, number>) {
  let inserted = 0;
  let skipped = 0;
  const types = new Map<string, { id: number; kodeType: string }>();
  const positions = new Map<string, { id: number; kodePosition: string }>();

  for (const item of machineSeeds) {
    let type = types.get(item.type);

    if (!type) {
      const [existingType] = await db
        .select({ id: machineTypes.id, kodeType: machineTypes.kodeType })
        .from(machineTypes)
        .where(eq(machineTypes.namaType, item.type))
        .limit(1);

      if (existingType) {
        type = existingType;
      } else {
        const [createdType] = await db
          .insert(machineTypes)
          .values({ kodeType: item.typeCode, namaType: item.type })
          .$returningId();
        type = { id: createdType.id, kodeType: item.typeCode };
      }

      types.set(item.type, type);
    }

    let position = positions.get(item.position);

    if (!position) {
      const [existingPosition] = await db
        .select({
          id: machinePositions.id,
          kodePosition: machinePositions.kodePosition,
        })
        .from(machinePositions)
        .where(eq(machinePositions.namaPosition, item.position))
        .limit(1);

      if (existingPosition) {
        position = existingPosition;
      } else {
        const [createdPosition] = await db
          .insert(machinePositions)
          .values({
            kodePosition: item.positionCode,
            namaPosition: item.position,
          })
          .$returningId();
        position = {
          id: createdPosition.id,
          kodePosition: item.positionCode,
        };
      }

      positions.set(item.position, position);
    }

    const barcodeCode = formatBarcodeCode(
      type.kodeType,
      position.kodePosition,
      item.noMesin,
    );

    const [existing] = await db
      .select({
        id: machines.id,
        machineTypeId: machines.machineTypeId,
        barcodeCode: machines.barcodeCode,
      })
      .from(machines)
      .where(eq(machines.kodeMesin, item.kodeMesin))
      .limit(1);

    if (existing) {
      if (!existing.machineTypeId || !existing.barcodeCode) {
        await db
          .update(machines)
          .set({
            machineTypeId: type.id,
            positionId: position.id,
            noMesin: item.noMesin,
            barcodeCode,
          })
          .where(eq(machines.id, existing.id));
      }

      skipped += 1;
      continue;
    }

    await db.insert(machines).values({
      kodeMesin: item.kodeMesin,
      namaMesin: item.namaMesin,
      divisionId: divisionIds.get(item.divisi) ?? null,
      merkTipe: item.merkTipe,
      status: item.status,
      machineTypeId: type.id,
      positionId: position.id,
      noMesin: item.noMesin,
      barcodeCode,
    });

    inserted += 1;
  }

  return { inserted, skipped, typeCount: types.size, positionCount: positions.size };
}

async function seedWorkReports() {
  const [{ value: existingCount }] = await db
    .select({ value: count() })
    .from(workReports);

  if (existingCount > 0) {
    return { inserted: 0, skipped: true as const };
  }

  const mechanics = await db
    .select({
      id: users.id,
      nomorKaryawan: users.nomorKaryawan,
      divisionId: users.divisionId,
    })
    .from(users)
    .where(eq(users.role, "mekanik"));

  const machineRows = await db
    .select({ id: machines.id })
    .from(machines);

  if (mechanics.length === 0 || machineRows.length === 0) {
    return { inserted: 0, skipped: true as const };
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const reportValues: (typeof workReports.$inferInsert)[] = [];

  // 36 laporan tersebar ±11 bulan ke belakang agar rekap mingguan,
  // bulanan, dan tahunan langsung memiliki data.
  for (let index = 0; index < 36; index += 1) {
    const mechanic = mechanics[index % mechanics.length];
    const machine = machineRows[(index * 2 + 1) % machineRows.length];
    const createdAt = new Date(
      now - index * 9 * dayMs - (1 + random()) * dayMs,
    );
    const durationSeconds = 900 + Math.floor(random() * 7200);
    const startTime = createdAt;
    const finishTime = new Date(startTime.getTime() + durationSeconds * 1000);
    const latitude = (-6.2088 + (random() - 0.5) * 0.02).toFixed(6);
    const longitude = (106.8456 + (random() - 0.5) * 0.02).toFixed(6);

    reportValues.push({
      userId: mechanic.id,
      nomorKaryawan: mechanic.nomorKaryawan,
      divisionId: mechanic.divisionId,
      machineId: machine.id,
      namaPelapor: pelaporSamples[index % pelaporSamples.length],
      kerusakan: kerusakanSamples[index % kerusakanSamples.length],
      keteranganTambahan:
        keteranganSamples[index % keteranganSamples.length],
      startTime,
      finishTime,
      durationSeconds,
      photoBeforeUrl: null,
      photoAfterUrl: null,
      photoSource: "camera",
      latitude,
      longitude,
      status: "selesai",
      createdAt,
    });
  }

  // Satu pekerjaan berjalan dan satu draft agar semua status terwakili.
  const inProgressMechanic = mechanics[0];
  const inProgressStart = new Date(now - 45 * 60 * 1000);

  reportValues.push({
    userId: inProgressMechanic.id,
    nomorKaryawan: inProgressMechanic.nomorKaryawan,
    divisionId: inProgressMechanic.divisionId,
    machineId: machineRows[0].id,
    namaPelapor: pelaporSamples[0],
    kerusakan: kerusakanSamples[0],
    keteranganTambahan: "Pengerjaan sedang berlangsung.",
    startTime: inProgressStart,
    finishTime: null,
    durationSeconds: null,
    photoBeforeUrl: null,
    photoAfterUrl: null,
    photoSource: "camera",
    latitude: null,
    longitude: null,
    status: "in_progress",
    createdAt: inProgressStart,
  });

  reportValues.push({
    userId: inProgressMechanic.id,
    nomorKaryawan: inProgressMechanic.nomorKaryawan,
    divisionId: inProgressMechanic.divisionId,
    machineId: machineRows[1].id,
    namaPelapor: pelaporSamples[1],
    kerusakan: kerusakanSamples[1],
    keteranganTambahan: "Draft laporan contoh.",
    startTime: null,
    finishTime: null,
    durationSeconds: null,
    photoBeforeUrl: null,
    photoAfterUrl: null,
    photoSource: "camera",
    latitude: null,
    longitude: null,
    status: "draft",
    createdAt: new Date(now - 2 * 60 * 60 * 1000),
  });

  await db.insert(workReports).values(reportValues);

  return { inserted: reportValues.length, skipped: false as const };
}

async function main() {
  console.log("Menjalankan seed tsw_database_mekanik...\n");

  const division = await seedDivisions();
  console.log(
    `Divisi       : ${division.inserted} dibuat, ${division.ids.size - division.inserted} sudah ada`,
  );

  const user = await seedUsers(division.ids);
  console.log(
    `User         : ${user.insertedCredentials.length} dibuat, ${user.skipped} sudah ada`,
  );

  const machine = await seedMachines(division.ids);
  console.log(
    `Mesin        : ${machine.inserted} dibuat, ${machine.skipped} sudah ada`,
  );

  const report = await seedWorkReports();
  console.log(
    report.skipped
      ? "Laporan      : dilewati (sudah ada data / master belum lengkap)"
      : `Laporan      : ${report.inserted} contoh dibuat`,
  );

  if (user.insertedCredentials.length > 0) {
    console.log("\nAkun yang baru dibuat (ganti password di produksi):");
    console.table(user.insertedCredentials);
  }

  console.log(`\nSeed selesai pada ${formatWib(new Date())} WIB.`);
}

main()
  .catch((error) => {
    console.error("Seed gagal:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
