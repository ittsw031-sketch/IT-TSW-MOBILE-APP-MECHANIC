import type { ReportStatus } from "./report";

export type RecapPeriod = "weekly" | "monthly" | "yearly" | "employee";

export type RecapRange = {
  from: string;
  to: string;
  fromUtc: string;
  toUtcExclusive: string;
};

export type RecapFilters = {
  userId: number | null;
  divisionId: number | null;
  machineId: number | null;
};

export type RecapAggregate = {
  totalReports: number;
  completedReports: number;
  unfinishedReports: number;
  durationReports: number;
  totalDurationSeconds: number;
  averageDurationSeconds: number;
};

export type RecapEmployeeInfo = {
  id: number;
  nomorKaryawan: string;
  nama: string;
  division: { id: number; namaDivisi: string } | null;
};

export type RecapEmployeeRow = RecapEmployeeInfo & RecapAggregate;

export type RecapReportItem = {
  id: number;
  createdAt: string | null;
  startTime: string | null;
  finishTime: string | null;
  durationSeconds: number | null;
  status: ReportStatus;
  kerusakan: string;
  namaPelapor: string;
  user: { id: number; nomorKaryawan: string; nama: string };
  division: { id: number; namaDivisi: string } | null;
  machine: { id: number; kodeMesin: string; namaMesin: string };
};

export type RecapResponse = {
  period: RecapPeriod;
  timezone: string;
  range: RecapRange;
  filters: RecapFilters;
  employee: RecapEmployeeInfo | null;
  division: { id: number; namaDivisi: string } | null;
  machine: { id: number; kodeMesin: string; namaMesin: string } | null;
  summary: RecapAggregate;
  employees: RecapEmployeeRow[];
  reports?: RecapReportItem[];
};

export type PerformanceResponse = Pick<
  RecapResponse,
  | "period"
  | "timezone"
  | "range"
  | "filters"
  | "summary"
  | "employees"
>;

/** State filter yang dipakai layar rekapan dan grafik performa. */
export type RecapFilterState = {
  period: RecapPeriod;
  date: string;
  from: string;
  to: string;
  userId: number | null;
  divisionId: number | null;
  machineId: number | null;
};

/** Query yang dikirim ke `/api/recaps`, `/api/analytics/performance`, dan export. */
export type RecapQueryParams = {
  period: RecapPeriod;
  date?: string;
  from?: string;
  to?: string;
  userId?: number | null;
  divisionId?: number | null;
  machineId?: number | null;
};

export const RECAP_PERIOD_LABELS: Record<RecapPeriod, string> = {
  weekly: "Mingguan",
  monthly: "Bulanan",
  yearly: "Tahunan",
  employee: "Per Karyawan",
};
