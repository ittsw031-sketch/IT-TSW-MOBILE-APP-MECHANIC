import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { generateQrSvg } from "@/lib/barcode";
import { ApiError, CORS_HEADERS, apiRoute, preflight } from "@/lib/http";
import { findMachineById } from "@/lib/machines";
import { parseIdParam } from "@/lib/route-utils";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** QR statis mesin dalam bentuk SVG, dilindungi JWT seperti endpoint lain. */
export const GET = apiRoute<RouteContext>(async (request, context) => {
  await requireAuth(request);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID mesin");
  const machine = await findMachineById(id);

  if (!machine) {
    throw new ApiError(404, "MACHINE_NOT_FOUND", "Mesin tidak ditemukan.");
  }

  if (!machine.barcodeCode) {
    throw new ApiError(
      404,
      "BARCODE_NOT_FOUND",
      "Mesin ini belum memiliki kode QR. Lengkapi tipe, posisi, dan nomor unit.",
    );
  }

  const svg = await generateQrSvg(machine.barcodeCode);

  return new NextResponse(svg, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Disposition": `inline; filename="${machine.barcodeCode}.svg"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const OPTIONS = preflight;
