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
    lastLatitude: varchar("last_latitude", { length: 50 }),
    lastLongitude: varchar("last_longitude", { length: 50 }),
    lastLocationAt: datetime("last_location_at"),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [index("idx_users_division").on(table.divisionId)],
);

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
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [index("idx_machines_division").on(table.divisionId)],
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
}));

export const machinesRelations = relations(machines, ({ one, many }) => ({
  division: one(divisions, {
    fields: [machines.divisionId],
    references: [divisions.id],
  }),
  workReports: many(workReports),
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
}));

export type Division = typeof divisions.$inferSelect;
export type NewDivision = typeof divisions.$inferInsert;

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Machine = typeof machines.$inferSelect;
export type NewMachine = typeof machines.$inferInsert;

export type WorkReport = typeof workReports.$inferSelect;
export type NewWorkReport = typeof workReports.$inferInsert;
