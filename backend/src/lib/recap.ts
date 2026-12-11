import { and, eq, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { z } from "zod";
import { db } from "@/db";
import { divisions, machines, users, workReports } from "@/db/schema";
import { ApiError } from "./http";

/**
 * Agregasi rekapan & performa.
 *
 * Semua batas periode dihitung di zona Asia/Jakarta (UTC+7, tanpa DST).
 * Minggu dimulai hari Senin pukul 00:00 WIB. Tanggal `createdAt` laporan
 * dipakai sebagai dasar periode karena selalu terisi, sedangkan `startTime`
 * boleh kosong pada laporan yang belum berjalan.
 */

export const RECAP_TIMEZONE = "Asia/Jakarta";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const RECAP_PERIODS = [
  "weekly",
  "monthly",
  "yearly",
  "employee",
] as const;

export type RecapPeriod = (typeof RECAP_PERIODS)[number];

type DateParts = { year: number; month: number; day: number };

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function parseDateParts(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1900 || year > 2999) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function formatDateParts(parts: DateParts): string {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

function partsToUtcDate(parts: DateParts): Date {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

function partsFromUtcDate(date: Date): DateParts {
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function addDays(parts: DateParts, amount: number): DateParts {
  return partsFromUtcDate(
    new Date(partsToUtcDate(parts).getTime() + amount * DAY_MS),
  );
}

function addMonths(parts: DateParts, amount: number): DateParts {
  return partsFromUtcDate(
    new Date(Date.UTC(parts.year, parts.month - 1 + amount, 1)),
  );
}

export function wibMidnightUtc(parts: DateParts): Date {
  return new Date(partsToUtcDate(parts).getTime() - WIB_OFFSET_MS);
}

export function todayWibParts(now = new Date()): DateParts {
  return partsFromUtcDate(new Date(now.getTime() + WIB_OFFSET_MS));
}

export function formatWibDateTime(value: Date | null): string {
  if (!value) {
    return "-";
  }

  const shifted = new Date(value.getTime() + WIB_OFFSET_MS);

  return (
    `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-` +
    `${pad(shifted.getUTCDate())} ${pad(shifted.getUTCHours())}:` +
    `${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`
  );
}

export function formatWibDate(value: Date | null): string {
  return formatWibDateTime(value).slice(0, 10);
}

const dateSchema = z
  .string({ error: "Tanggal tidak valid." })
  .trim()
  .refine((value) => parseDateParts(value) !== null, {
    message: "Tanggal harus berformat YYYY-MM-DD dan valid.",
  });

const idSchema = (label: string) =>
  z.coerce
    .number({ error: `${label} tidak valid.` })
    .int(`${label} tidak valid.`)
    .positive(`${label} tidak valid.`);

const recapQuerySchema = z
  .object({
    period: z.enum(RECAP_PERIODS, { error: "Periode rekapan tidak valid." }).default("monthly"),
    date: dateSchema.optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    userId: idSchema("userId").optional(),
    divisionId: idSchema("divisionId").optional(),
    machineId: idSchema("machineId").optional(),
  })
  .superRefine((value, ctx) => {
    if (value.period === "employee") {
      if (value.userId === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["userId"],
          message: "userId wajib diisi untuk rekapan per karyawan.",
        });
      }

      if (value.from === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["from"],
          message: "from wajib diisi untuk rekapan per karyawan.",
        });
      }

      if (value.to === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["to"],
          message: "to wajib diisi untuk rekapan per karyawan.",
        });
      }

      if (
        value.from !== undefined &&
        value.to !== undefined &&
        value.from > value.to
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["to"],
          message: "Tanggal to tidak boleh lebih awal daripada from.",
        });
      }
    } else if (value.from !== undefined || value.to !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["from"],
        message: "Parameter from/to hanya dipakai untuk period=employee.",
      });
    }
  });

type RecapQueryInput = z.infer<typeof recapQuerySchema>;

export type RecapRange = {
  period: RecapPeriod;
  from: string;
  to: string;
  fromUtc: Date;
  toUtcExclusive: Date;
};

export type RecapFilters = {
  userId: number | null;
  divisionId: number | null;
  machineId: number | null;
};

export type RecapEmployeeInfo = {
  id: number;
  nomorKaryawan: string;
  nama: string;
  division: { id: number; namaDivisi: string } | null;
};

export type RecapAggregate = {
  totalReports: number;
  completedReports: number;
  unfinishedReports: number;
  durationReports: number;
  totalDurationSeconds: number;
  averageDurationSeconds: number;
};

export type RecapEmployeeRow = RecapEmployeeInfo & RecapAggregate;

export type WorkReportStatus = "draft" | "in_progress" | "selesai";

export type RecapReportItem = {
  id: number;
  createdAt: Date | null;
  startTime: Date | null;
  finishTime: Date | null;
  durationSeconds: number | null;
  status: WorkReportStatus;
  kerusakan: string;
  namaPelapor: string;
  user: { id: number; nomorKaryawan: string; nama: string };
  division: { id: number; namaDivisi: string } | null;
  machine: { id: number; kodeMesin: string; namaMesin: string };
};

export type RecapQuery = {
  range: RecapRange;
  filters: RecapFilters;
  employee: RecapEmployeeInfo | null;
  division: { id: number; namaDivisi: string } | null;
  machine: { id: number; kodeMesin: string; namaMesin: string } | null;
};

export type RecapDataset = {
  query: RecapQuery;
  summary: RecapAggregate;
  employees: RecapEmployeeRow[];
  reports: RecapReportItem[];
};

function queryString(
  params: URLSearchParams,
  key: string,
): string | undefined {
  const value = params.get(key);

  if (value === null || value.trim().length === 0) {
    return undefined;
  }

  return value.trim();
}

function resolveRange(input: RecapQueryInput): RecapRange {
  if (input.period === "employee") {
    const from = parseDateParts(input.from as string);
    const to = parseDateParts(input.to as string);

    if (!from || !to) {
      throw new ApiError(400, "INVALID_DATE", "Tanggal rekapan tidak valid.");
    }

    return {
      period: "employee",
      from: formatDateParts(from),
      to: formatDateParts(to),
      fromUtc: wibMidnightUtc(from),
      toUtcExclusive: wibMidnightUtc(addDays(to, 1)),
    };
  }

  const anchor = input.date
    ? parseDateParts(input.date)
    : todayWibParts();

  if (!anchor) {
    throw new ApiError(400, "INVALID_DATE", "Tanggal rekapan tidak valid.");
  }

  if (input.period === "weekly") {
    const weekday = partsToUtcDate(anchor).getUTCDay();
    const monday = addDays(anchor, -((weekday + 6) % 7));
    const end = addDays(monday, 7);

    return {
      period: "weekly",
      from: formatDateParts(monday),
      to: formatDateParts(addDays(end, -1)),
      fromUtc: wibMidnightUtc(monday),
      toUtcExclusive: wibMidnightUtc(end),
    };
  }

  if (input.period === "monthly") {
    const start: DateParts = {
      year: anchor.year,
      month: anchor.month,
      day: 1,
    };
    const end = addMonths(start, 1);

    return {
      period: "monthly",
      from: formatDateParts(start),
      to: formatDateParts(addDays(end, -1)),
      fromUtc: wibMidnightUtc(start),
      toUtcExclusive: wibMidnightUtc(end),
    };
  }

  const start: DateParts = { year: anchor.year, month: 1, day: 1 };
  const end: DateParts = { year: anchor.year + 1, month: 1, day: 1 };

  return {
    period: "yearly",
    from: formatDateParts(start),
    to: formatDateParts(addDays(end, -1)),
    fromUtc: wibMidnightUtc(start),
    toUtcExclusive: wibMidnightUtc(end),
  };
}

async function findFilterUser(
  userId: number,
): Promise<RecapEmployeeInfo> {
  const userDivision = alias(divisions, "recap_filter_user_division");

  const [row] = await db
    .select({
      id: users.id,
      nomorKaryawan: users.nomorKaryawan,
      nama: users.nama,
      divisionId: users.divisionId,
      divisionNama: userDivision.namaDivisi,
    })
    .from(users)
    .leftJoin(userDivision, eq(users.divisionId, userDivision.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!row) {
    throw new ApiError(
      400,
      "INVALID_USER",
      "Karyawan yang dipilih tidak ditemukan.",
    );
  }

  return {
    id: row.id,
    nomorKaryawan: row.nomorKaryawan,
    nama: row.nama,
    division:
      row.divisionId !== null && row.divisionNama !== null
        ? { id: row.divisionId, namaDivisi: row.divisionNama }
        : null,
  };
}

async function findFilterDivision(
  divisionId: number,
): Promise<{ id: number; namaDivisi: string }> {
  const [row] = await db
    .select({ id: divisions.id, namaDivisi: divisions.namaDivisi })
    .from(divisions)
    .where(eq(divisions.id, divisionId))
    .limit(1);

  if (!row) {
    throw new ApiError(
      400,
      "INVALID_DIVISION",
      "Divisi yang dipilih tidak ditemukan.",
    );
  }

  return row;
}

async function findFilterMachine(
  machineId: number,
): Promise<{ id: number; kodeMesin: string; namaMesin: string }> {
  const [row] = await db
    .select({
      id: machines.id,
      kodeMesin: machines.kodeMesin,
      namaMesin: machines.namaMesin,
    })
    .from(machines)
    .where(eq(machines.id, machineId))
    .limit(1);

  if (!row) {
    throw new ApiError(
      400,
      "INVALID_MACHINE",
      "Mesin yang dipilih tidak ditemukan.",
    );
  }

  return row;
}

/**
 * Membaca query string, memvalidasi filter, lalu menghitung batas periode.
 * Melempar ZodError untuk parameter yang salah agar route mengembalikan 400
 * dengan format error yang sama seperti endpoint lain.
 */
export async function readRecapQuery(
  params: URLSearchParams,
): Promise<RecapQuery> {
  const parsed = recapQuerySchema.safeParse({
    period: queryString(params, "period") ?? "monthly",
    date: queryString(params, "date"),
    from: queryString(params, "from"),
    to: queryString(params, "to"),
    userId: queryString(params, "userId"),
    divisionId: queryString(params, "divisionId"),
    machineId: queryString(params, "machineId"),
  });

  if (!parsed.success) {
    throw parsed.error;
  }

  const input = parsed.data;
  const range = resolveRange(input);

  const employee = input.userId
    ? await findFilterUser(input.userId)
    : null;
  const division = input.divisionId
    ? await findFilterDivision(input.divisionId)
    : null;
  const machine = input.machineId
    ? await findFilterMachine(input.machineId)
    : null;

  return {
    range,
    filters: {
      userId: input.userId ?? null,
      divisionId: input.divisionId ?? null,
      machineId: input.machineId ?? null,
    },
    employee,
    division,
    machine,
  };
}

function emptyAggregate(): RecapAggregate {
  return {
    totalReports: 0,
    completedReports: 0,
    unfinishedReports: 0,
    durationReports: 0,
    totalDurationSeconds: 0,
    averageDurationSeconds: 0,
  };
}

function effectiveDuration(row: {
  status: WorkReportStatus;
  durationSeconds: number | null;
  startTime: Date | null;
  finishTime: Date | null;
}): number | null {
  if (row.status !== "selesai") {
    return null;
  }

  if (row.durationSeconds !== null && row.durationSeconds >= 0) {
    return row.durationSeconds;
  }

  if (row.startTime && row.finishTime) {
    const seconds = Math.round(
      (row.finishTime.getTime() - row.startTime.getTime()) / 1000,
    );

    return seconds >= 0 ? seconds : null;
  }

  return null;
}

function addToAggregate(
  aggregate: RecapAggregate,
  row: {
    status: WorkReportStatus;
    durationSeconds: number | null;
    startTime: Date | null;
    finishTime: Date | null;
  },
): void {
  aggregate.totalReports += 1;

  if (row.status !== "selesai") {
    aggregate.unfinishedReports += 1;
    return;
  }

  aggregate.completedReports += 1;

  const duration = effectiveDuration(row);

  if (duration !== null) {
    aggregate.durationReports += 1;
    aggregate.totalDurationSeconds += duration;
  }
}

function finalizeAggregate(aggregate: RecapAggregate): RecapAggregate {
  aggregate.averageDurationSeconds =
    aggregate.durationReports > 0
      ? Math.round(aggregate.totalDurationSeconds / aggregate.durationReports)
      : 0;

  return aggregate;
}

/**
 * Mengambil seluruh laporan pada periode lalu mengagregasi per karyawan.
 * `reports` selalu dikembalikan untuk kebutuhan export; endpoint recap hanya
 * menampilkannya pada mode per karyawan agar response tetap ringkas.
 */
export async function loadRecapDataset(
  query: RecapQuery,
): Promise<RecapDataset> {
  const userDivision = alias(divisions, "recap_user_division");
  const reportDivision = alias(divisions, "recap_report_division");

  // Batas dikirim sebagai epoch lalu dikonversi MySQL memakai zona sesi.
  // Cara ini tidak bergantung pada timezone server/sesi DB (mis. SYSTEM WIB
  // vs UTC), sehingga jendela tetap tepat sesuai instan UTC yang dihitung
  // dari tanggal Asia/Jakarta.
  const fromEpoch = Math.floor(query.range.fromUtc.getTime() / 1000);
  const toEpoch = Math.floor(query.range.toUtcExclusive.getTime() / 1000);

  const conditions: SQL[] = [
    sql`${workReports.createdAt} >= FROM_UNIXTIME(${fromEpoch})`,
    sql`${workReports.createdAt} < FROM_UNIXTIME(${toEpoch})`,
  ];

  if (query.filters.userId !== null) {
    conditions.push(eq(workReports.userId, query.filters.userId));
  }

  if (query.filters.divisionId !== null) {
    conditions.push(eq(workReports.divisionId, query.filters.divisionId));
  }

  if (query.filters.machineId !== null) {
    conditions.push(eq(workReports.machineId, query.filters.machineId));
  }

  const rows = await db
    .select({
      id: workReports.id,
      userId: workReports.userId,
      userNama: users.nama,
      userNomorKaryawan: users.nomorKaryawan,
      userDivisionId: users.divisionId,
      userDivisionNama: userDivision.namaDivisi,
      reportDivisionId: workReports.divisionId,
      reportDivisionNama: reportDivision.namaDivisi,
      machineId: workReports.machineId,
      machineKode: machines.kodeMesin,
      machineNama: machines.namaMesin,
      kerusakan: workReports.kerusakan,
      namaPelapor: workReports.namaPelapor,
      startTime: workReports.startTime,
      finishTime: workReports.finishTime,
      durationSeconds: workReports.durationSeconds,
      status: workReports.status,
      createdAt: workReports.createdAt,
    })
    .from(workReports)
    .innerJoin(users, eq(workReports.userId, users.id))
    .innerJoin(machines, eq(workReports.machineId, machines.id))
    .leftJoin(reportDivision, eq(workReports.divisionId, reportDivision.id))
    .leftJoin(userDivision, eq(users.divisionId, userDivision.id))
    .where(and(...conditions));

  const summary = emptyAggregate();
  const employeeMap = new Map<
    number,
    { info: RecapEmployeeInfo; aggregate: RecapAggregate }
  >();

  for (const row of rows) {
    addToAggregate(summary, row);

    let entry = employeeMap.get(row.userId);

    if (!entry) {
      entry = {
        info: {
          id: row.userId,
          nomorKaryawan: row.userNomorKaryawan,
          nama: row.userNama,
          division:
            row.userDivisionId !== null && row.userDivisionNama !== null
              ? { id: row.userDivisionId, namaDivisi: row.userDivisionNama }
              : null,
        },
        aggregate: emptyAggregate(),
      };

      employeeMap.set(row.userId, entry);
    }

    addToAggregate(entry.aggregate, row);
  }

  const employees: RecapEmployeeRow[] = [...employeeMap.values()].map(
    (entry) => ({
      ...entry.info,
      ...finalizeAggregate(entry.aggregate),
    }),
  );

  if (
    query.range.period === "employee" &&
    query.employee &&
    !employeeMap.has(query.employee.id)
  ) {
    employees.push({
      ...query.employee,
      ...emptyAggregate(),
    });
  }

  employees.sort(
    (a, b) =>
      b.completedReports - a.completedReports ||
      a.nama.localeCompare(b.nama, "id"),
  );

  return {
    query,
    summary: finalizeAggregate(summary),
    employees,
    reports: rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      startTime: row.startTime,
      finishTime: row.finishTime,
      durationSeconds: effectiveDuration(row),
      status: row.status,
      kerusakan: row.kerusakan,
      namaPelapor: row.namaPelapor,
      user: {
        id: row.userId,
        nomorKaryawan: row.userNomorKaryawan,
        nama: row.userNama,
      },
      division:
        row.reportDivisionId !== null && row.reportDivisionNama !== null
          ? {
              id: row.reportDivisionId,
              namaDivisi: row.reportDivisionNama,
            }
          : null,
      machine: {
        id: row.machineId,
        kodeMesin: row.machineKode,
        namaMesin: row.machineNama,
      },
    })),
  };
}

export function serializeRecapRange(range: RecapRange) {
  return {
    from: range.from,
    to: range.to,
    fromUtc: range.fromUtc.toISOString(),
    toUtcExclusive: range.toUtcExclusive.toISOString(),
  };
}
