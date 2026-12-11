import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { buildRecapExcel, buildRecapFilename } from "@/lib/exports";
import { CORS_HEADERS, apiRoute, preflight } from "@/lib/http";
import {
  loadRecapDataset,
  readRecapQuery,
} from "@/lib/recap";

export const GET = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const query = await readRecapQuery(new URL(request.url).searchParams);
  const dataset = await loadRecapDataset(query);
  const buffer = await buildRecapExcel(dataset);
  const fileName = buildRecapFilename(dataset, "xlsx");

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(buffer.length),
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const OPTIONS = preflight;
