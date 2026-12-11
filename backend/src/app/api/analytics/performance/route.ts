import { requireRole } from "@/lib/auth";
import { apiRoute, apiSuccess, preflight } from "@/lib/http";
import {
  RECAP_TIMEZONE,
  loadRecapDataset,
  readRecapQuery,
  serializeRecapRange,
} from "@/lib/recap";

/**
 * Data grafik performa karyawan: jumlah pekerjaan selesai dan rata-rata
 * durasi pengerjaan pada periode terpilih. Hanya karyawan yang memiliki
 * minimal satu laporan selesai yang ditampilkan.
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
    summary: dataset.summary,
    employees: dataset.employees.filter(
      (employee) => employee.completedReports > 0,
    ),
  });
});

export const OPTIONS = preflight;
