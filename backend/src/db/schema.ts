import { relations } from "drizzle-orm";
import {
  boolean,
  datetime,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Skema database `tsw_database_mekanik`.
 * Nama kolom mengikuti PRD (snake_case), sedangkan nama properti TypeScript
 * memakai camelCase agar konsisten dengan kontrak API.
 */

export const divisions = mysqlTable("divisions", {
  id: int("id").autoincrement().primaryKey(),
  namaDivisi: varchar("nama_divisi", { length: 100 }).notNull().unique(),
  keterangan: text("keterangan"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const users = mysqlTable(
  "users",
  {
    id: int("id").autoincrement().primaryKey(),
    nomorKaryawan: varchar("nomor_karyawan", { length: 50 }).notNull().unique(),
    nama: varchar("nama", { length: 100 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    role: mysqlEnum("role", ["admin", "mekanik"]).notNull().default("mekanik"),
    isActive: boolean("is_active").notNull().default(true),
    divisionId: int("division_id").references(() => divisions.id, {
      onDelete: "set null",
    }),
    allowGalleryUpload: boolean("allow_gallery_upload").notNull().default(false),
    allowLocationTracking: boolean("allow_location_tracking")
      .notNull()
      .default(true),
    /**
     * ACC Admin: mekanik boleh membuat laporan kerja tanpa memindai QR mesin.
     * Setiap laporan tanpa scan dicatat sebagai `admin_override`.
     */
    allowDirectReport: boolean("allow_direct_report").notNull().default(false),
    lastLatitude: varchar("last_latitude", { length: 50 }),
    lastLongitude: varchar("last_longitude", { length: 50 }),
    lastLocationAt: datetime("last_location_at"),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [index("idx_users_division").on(table.divisionId)],
);

/** Master tipe mesin, mis. `SCREW COMPRESSOR` dengan kode unik `SC`. */
export const machineTypes = mysqlTable("machine_types", {
  id: int("id").autoincrement().primaryKey(),
  kodeType: varchar("kode_type", { length: 16 }).notNull().unique(),
  namaType: varchar("nama_type", { length: 160 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

/** Master posisi/area mesin, mis. `LINE 1` dengan kode unik `L1`. */
export const machinePositions = mysqlTable("machine_positions", {
  id: int("id").autoincrement().primaryKey(),
  kodePosition: varchar("kode_position", { length: 16 }).notNull().unique(),
  namaPosition: varchar("nama_position", { length: 120 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const machines = mysqlTable(
  "machines",
  {
    id: int("id").autoincrement().primaryKey(),
    kodeMesin: varchar("kode_mesin", { length: 50 }).notNull().unique(),
    namaMesin: varchar("nama_mesin", { length: 100 }).notNull(),
    divisionId: int("division_id").references(() => divisions.id, {
      onDelete: "set null",
    }),
    merkTipe: varchar("merk_tipe", { length: 100 }),
    status: mysqlEnum("status", ["normal", "rusak", "maintenance"])
      .notNull()
      .default("normal"),
    /** Relasi ke master tipe; `null` untuk mesin lama sebelum fitur QR. */
    machineTypeId: int("machine_type_id").references(() => machineTypes.id, {
      onDelete: "set null",
    }),
    positionId: int("position_id").references(() => machinePositions.id, {
      onDelete: "set null",
    }),
    /** Nomor unit mesin dalam satu tipe + posisi, mis. 1 untuk `...-001`. */
    noMesin: int("no_mesin"),
    /** Kode QR statis `TYPE-POS-NO` (huruf besar). */
    barcodeCode: varchar("barcode_code", { length: 64 }).unique(),
    /** Path publik foto mesin, mis. `/api/files/machines/12/...jpg`. */
    photoPath: varchar("photo_path", { length: 255 }),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [
    index("idx_machines_division").on(table.divisionId),
    index("idx_machines_type").on(table.machineTypeId),
    index("idx_machines_position").on(table.positionId),
    uniqueIndex("uq_machines_unit").on(
      table.machineTypeId,
      table.positionId,
      table.noMesin,
    ),
  ],
);

/**
 * Sesi scan QR. Berlaku 30 menit dan sekali pakai; `used_at` diisi saat
 * laporan kerja berhasil dikirim.
 */
export const machineScans = mysqlTable(
  "machine_scans",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    machineId: int("machine_id")
      .notNull()
      .references(() => machines.id, { onDelete: "cascade" }),
    scannedCode: varchar("scanned_code", { length: 64 }).notNull(),
    scannedAt: datetime("scanned_at").notNull(),
    expiresAt: datetime("expires_at").notNull(),
    usedAt: datetime("used_at"),
    cancelledAt: datetime("cancelled_at"),
  },
  (table) => [
    index("idx_scans_user").on(table.userId),
    index("idx_scans_machine").on(table.machineId),
    index("idx_scans_expires").on(table.expiresAt),
  ],
);

export const workReports = mysqlTable(
  "work_reports",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    nomorKaryawan: varchar("nomor_karyawan", { length: 50 }).notNull(),
    divisionId: int("division_id").references(() => divisions.id, {
      onDelete: "set null",
    }),
    machineId: int("machine_id")
      .notNull()
      .references(() => machines.id, { onDelete: "restrict" }),
    /** Sesi scan yang dipakai; `null` untuk laporan lama / ACC Admin. */
    scanId: int("scan_id").references(() => machineScans.id, {
      onDelete: "set null",
    }),
    scanSource: mysqlEnum("scan_source", ["scan", "admin_override", "legacy"])
      .notNull()
      .default("legacy"),
    namaPelapor: varchar("nama_pelapor", { length: 100 }).notNull(),
    kerusakan: text("kerusakan").notNull(),
    keteranganTambahan: text("keterangan_tambahan"),
    startTime: datetime("start_time"),
    finishTime: datetime("finish_time"),
    durationSeconds: int("duration_seconds"),
    photoBeforeUrl: varchar("photo_before_url", { length: 255 }),
    photoAfterUrl: varchar("photo_after_url", { length: 255 }),
    photoSource: mysqlEnum("photo_source", ["camera", "gallery", "mixed"])
      .notNull()
      .default("camera"),
    latitude: varchar("latitude", { length: 50 }),
    longitude: varchar("longitude", { length: 50 }),
    status: mysqlEnum("status", ["draft", "in_progress", "selesai"])
      .notNull()
      .default("in_progress"),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [
    index("idx_reports_user_created").on(table.userId, table.createdAt),
    index("idx_reports_created").on(table.createdAt),
    index("idx_reports_division").on(table.divisionId),
    index("idx_reports_machine").on(table.machineId),
  ],
);

export const divisionsRelations = relations(divisions, ({ many }) => ({
  users: many(users),
  machines: many(machines),
  workReports: many(workReports),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  division: one(divisions, {
    fields: [users.divisionId],
    references: [divisions.id],
  }),
  workReports: many(workReports),
  scans: many(machineScans),
}));

export const machineTypesRelations = relations(machineTypes, ({ many }) => ({
  machines: many(machines),
}));

export const machinePositionsRelations = relations(
  machinePositions,
  ({ many }) => ({
    machines: many(machines),
  }),
);

export const machinesRelations = relations(machines, ({ one, many }) => ({
  division: one(divisions, {
    fields: [machines.divisionId],
    references: [divisions.id],
  }),
  machineType: one(machineTypes, {
    fields: [machines.machineTypeId],
    references: [machineTypes.id],
  }),
  position: one(machinePositions, {
    fields: [machines.positionId],
    references: [machinePositions.id],
  }),
  workReports: many(workReports),
  scans: many(machineScans),
}));

export const machineScansRelations = relations(machineScans, ({ one }) => ({
  user: one(users, {
    fields: [machineScans.userId],
    references: [users.id],
  }),
  machine: one(machines, {
    fields: [machineScans.machineId],
    references: [machines.id],
  }),
}));

export const workReportsRelations = relations(workReports, ({ one }) => ({
  user: one(users, {
    fields: [workReports.userId],
    references: [users.id],
  }),
  division: one(divisions, {
    fields: [workReports.divisionId],
    references: [divisions.id],
  }),
  machine: one(machines, {
    fields: [workReports.machineId],
    references: [machines.id],
  }),
  scan: one(machineScans, {
    fields: [workReports.scanId],
    references: [machineScans.id],
  }),
}));

export type Division = typeof divisions.$inferSelect;
export type NewDivision = typeof divisions.$inferInsert;

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type MachineType = typeof machineTypes.$inferSelect;
export type NewMachineType = typeof machineTypes.$inferInsert;

export type MachinePosition = typeof machinePositions.$inferSelect;
export type NewMachinePosition = typeof machinePositions.$inferInsert;

export type Machine = typeof machines.$inferSelect;
export type NewMachine = typeof machines.$inferInsert;

export type MachineScan = typeof machineScans.$inferSelect;
export type NewMachineScan = typeof machineScans.$inferInsert;

export type WorkReport = typeof workReports.$inferSelect;
export type NewWorkReport = typeof workReports.$inferInsert;
