import { NextResponse } from "next/server";
import { and, asc, eq, like, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { machinePositions, machines, machineTypes } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { generateQrSvg } from "@/lib/barcode";
import { CORS_HEADERS, apiRoute, preflight } from "@/lib/http";
import { parseIdParam } from "@/lib/route-utils";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Halaman label QR siap cetak (browser: Ctrl/Cmd + P).
 *
 * Admin dapat mengirim header Authorization seperti biasa, atau membuka
 * tautan dengan `?token=<jwt>` agar bisa dicetak langsung dari browser.
 * Endpoint tetap memvalidasi role admin di server.
 */
export const GET = apiRoute(async (request) => {
  const url = new URL(request.url);
  const queryToken = url.searchParams.get("token");
  const authRequest =
    queryToken && !request.headers.get("authorization")
      ? new Request(request.url, {
          headers: { authorization: `Bearer ${queryToken}` },
        })
      : request;

  await requireRole(authRequest, ["admin"]);

  const params = url.searchParams;
  const conditions: SQL[] = [];
  const typeIdRaw = params.get("machineTypeId");
  const positionIdRaw = params.get("positionId");
  const search = params.get("search")?.trim();
  const limitRaw = Number(params.get("limit") ?? "60");
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(Math.trunc(limitRaw), 1), 300)
    : 60;

  if (typeIdRaw) {
    conditions.push(
      eq(machines.machineTypeId, parseIdParam(typeIdRaw, "Filter machineTypeId")),
    );
  }

  if (positionIdRaw) {
    conditions.push(
      eq(machines.positionId, parseIdParam(positionIdRaw, "Filter positionId")),
    );
  }

  if (search) {
    const term = `%${search}%`;
    const searchCondition = or(
      like(machines.kodeMesin, term),
      like(machines.barcodeCode, term),
      like(machineTypes.namaType, term),
      like(machinePositions.namaPosition, term),
    );

    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  let query = db
    .select({
      id: machines.id,
      barcodeCode: machines.barcodeCode,
      noMesin: machines.noMesin,
      namaType: machineTypes.namaType,
      namaPosition: machinePositions.namaPosition,
    })
    .from(machines)
    .leftJoin(machineTypes, eq(machines.machineTypeId, machineTypes.id))
    .leftJoin(machinePositions, eq(machines.positionId, machinePositions.id))
    .$dynamic();

  if (conditions.length > 0) {
    query = query.where(and(...conditions));
  }

  const rows = await query
    .orderBy(
      asc(machineTypes.namaType),
      asc(machinePositions.namaPosition),
      asc(machines.noMesin),
    )
    .limit(limit);

  const labels = await Promise.all(
    rows
      .filter((row) => row.barcodeCode)
      .map(async (row) => ({
        ...row,
        svg: await generateQrSvg(row.barcodeCode as string),
      })),
  );

  const cards = labels
    .map(
      (label) => `
        <article class="label">
          <div class="qr">${label.svg}</div>
          <div class="meta">
            <strong>${escapeHtml(label.barcodeCode ?? "")}</strong>
            <span>${escapeHtml(label.namaType ?? "-")}</span>
            <span>${escapeHtml(label.namaPosition ?? "-")} · Unit ${label.noMesin ?? "-"}</span>
            <span class="brand">PT THREE SIX WORLD</span>
          </div>
        </article>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Label QR Mesin TSW</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; margin: 16px; color: #0b1f33; }
    header { margin-bottom: 16px; }
    header h1 { font-size: 18px; margin: 0 0 4px; }
    header p { margin: 0; font-size: 12px; color: #5b6b7f; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
    .label { border: 1px solid #b6c2d2; border-radius: 10px; padding: 10px; display: flex; gap: 10px; align-items: center; break-inside: avoid; }
    .qr { width: 84px; height: 84px; flex: 0 0 84px; }
    .qr svg { width: 100%; height: 100%; display: block; }
    .meta { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .meta strong { font-size: 13px; letter-spacing: 0.3px; }
    .meta span { font-size: 11px; color: #33475c; }
    .brand { margin-top: 4px; font-size: 9px; letter-spacing: 0.8px; color: #5b6b7f; text-transform: uppercase; }
    @media print {
      body { margin: 0; }
      header { display: none; }
      .grid { grid-template-columns: repeat(3, 1fr); gap: 6px; }
      .label { border-color: #8a97a8; border-radius: 6px; }
    }
  </style>
</head>
<body>
  <header>
    <h1>Label QR Mesin</h1>
    <p>${labels.length} label · cetak dengan Ctrl/Cmd + P. Tempelkan label pada unit mesin sesuai kode.</p>
  </header>
  <section class="grid">${cards || '<p>Tidak ada mesin dengan kode QR pada filter ini.</p>'}</section>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const OPTIONS = preflight;
