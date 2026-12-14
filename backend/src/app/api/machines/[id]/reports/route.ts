import { ApiError, apiRoute, apiSuccess, preflight } from "@/lib/http";
import { requireAuth } from "@/lib/auth";
import { loadMachineHistory } from "@/lib/machine-scans";
import { findMachineById } from "@/lib/machines";
import { parseIdParam } from "@/lib/route-utils";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Riwayat perbaikan mesin; dapat dibaca semua pengguna yang login. */
export const GET = apiRoute<RouteContext>(async (request, context) => {
  await requireAuth(request);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID mesin");
  const machine = await findMachineById(id, request);

  if (!machine) {
    throw new ApiError(404, "MACHINE_NOT_FOUND", "Mesin tidak ditemukan.");
  }

  const history = await loadMachineHistory(id, request);

  return apiSuccess({ machine, history });
});

export const OPTIONS = preflight;
