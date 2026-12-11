import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { buildRecapFilename, buildRecapPdf } from "@/lib/exports";
import { CORS_HEADERS, apiRoute, preflight } from "@/lib/http";
import {
  loadRecapDataset,
  readRecapQuery,
} from "@/lib/recap";

export const GET = apiRoute(async (request) => {
  await requireRole(request, ["admin"]);

  const query = await readRecapQuery(new URL(request.url).searchParams);
  const dataset = await loadRecapDataset(query);
  const buffer = buildRecapPdf(dataset);
  const fileName = buildRecapFilename(dataset, "pdf");

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/pdf",
      "Content-Length": String(buffer.length),
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const OPTIONS = preflight;
