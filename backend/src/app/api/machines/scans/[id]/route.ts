import { requireAuth } from "@/lib/auth";
import { ApiError, apiNoContent, apiRoute, apiSuccess, preflight } from "@/lib/http";
import {
  cancelScan,
  findScanById,
  loadMachineHistory,
  toScanSessionResponse,
} from "@/lib/machine-scans";
import { findMachineById } from "@/lib/machines";
import { parseIdParam } from "@/lib/route-utils";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export const GET = apiRoute<RouteContext>(async (request, context) => {
  const user = await requireAuth(request);
  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID sesi scan");

  const scan = await findScanById(id);

  if (!scan) {
    throw new ApiError(404, "SCAN_NOT_FOUND", "Sesi scan tidak ditemukan.");
  }

  if (user.role !== "admin" && scan.userId !== user.id) {
    throw new ApiError(
      403,
      "SCAN_FORBIDDEN",
      "Sesi scan ini bukan milik akun Anda.",
    );
  }

  const machine = await findMachineById(scan.machineId, request);

  if (!machine) {
    throw new ApiError(
      404,
      "MACHINE_NOT_FOUND",
      "Mesin pada sesi scan tidak ditemukan.",
    );
  }

  const history = await loadMachineHistory(machine.id, request);

  return apiSuccess({
    scan: toScanSessionResponse(scan),
    machine,
    history,
  });
});

/** Tombol Batal pada layar hasil scan membatalkan sesi agar tidak terpakai. */
export const DELETE = apiRoute<RouteContext>(async (request, context) => {
  const user = await requireAuth(request);
  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID sesi scan");

  await cancelScan(id, user.id, user.role === "admin");

  return apiNoContent();
});

export const OPTIONS = preflight;
