import { requireRole } from "@/lib/auth";
import { apiRoute, apiSuccess, preflight } from "@/lib/http";
import {
  RECAP_TIMEZONE,
  loadRecapDataset,
  readRecapQuery,
  serializeRecapRange,
} from "@/lib/recap";

/**
 * Rekapan mingguan, bulanan, tahunan, dan per karyawan.
 *
 * Query:
 *   period=weekly|monthly|yearly (default monthly) + date=YYYY-MM-DD
 *   period=employee + userId + from + to (tanggal WIB, inklusif)
 *   userId / divisionId / machineId opsional sebagai filter.
 */
export const GET = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const query = await readRecapQuery(new URL(request.url).searchParams);
  const dataset = await loadRecapDataset(query);

  return apiSuccess({
    period: query.range.period,
    timezone: RECAP_TIMEZONE,
    range: serializeRecapRange(query.range),
    filters: query.filters,
    employee: query.employee,
    division: query.division,
    machine: query.machine,
    summary: dataset.summary,
    employees: dataset.employees,
    ...(query.range.period === "employee"
      ? { reports: dataset.reports }
      : {}),
  });
});

export const OPTIONS = preflight;
