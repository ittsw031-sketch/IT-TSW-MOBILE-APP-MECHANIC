import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import {
  ApiError,
  apiRoute,
  apiSuccess,
  preflight,
  readJson,
  validationError,
} from "@/lib/http";
import {
  createMachineScan,
  loadMachineHistory,
  toScanSessionResponse,
} from "@/lib/machine-scans";
import { findMachineByBarcode } from "@/lib/machines";

const scanSchema = z.object({
  code: z
    .string({ error: "Kode QR wajib dikirim." })
    .trim()
    .min(1, "Kode QR wajib dikirim.")
    .max(64, "Kode QR tidak valid."),
});

/**
 * Membuat sesi scan 30 menit yang sekali pakai. QR hanya berisi kode statis
 * `TYPE-POS-NO`; sesi dan validasinya sepenuhnya di server.
 */
export const POST = apiRoute(async (request) => {
  const user = await requireAuth(request);

  const body = await readJson(request);
  const parsed = scanSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const machine = await findMachineByBarcode(parsed.data.code, request);

  if (!machine) {
    throw new ApiError(
      404,
      "MACHINE_NOT_FOUND",
      "QR tidak dikenali. Pastikan Anda memindai label mesin TSW.",
    );
  }

  const scan = await createMachineScan({
    userId: user.id,
    machineId: machine.id,
    scannedCode: machine.barcodeCode ?? parsed.data.code.trim().toUpperCase(),
  });

  const history = await loadMachineHistory(machine.id, request);

  return apiSuccess(
    {
      scan: toScanSessionResponse(scan),
      machine,
      history,
    },
    201,
  );
});

export const OPTIONS = preflight;
