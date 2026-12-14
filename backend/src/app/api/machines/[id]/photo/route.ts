import { eq } from "drizzle-orm";
import { db } from "@/db";
import { machines } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { ApiError, apiRoute, apiSuccess, preflight } from "@/lib/http";
import { findMachineById } from "@/lib/machines";
import { parseIdParam } from "@/lib/route-utils";
import {
  deleteStoredFileByPublicPath,
  saveMachinePhoto,
} from "@/lib/storage";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function readPhoto(form: FormData): File {
  const entry = form.get("photo");

  if (
    entry === null ||
    typeof entry === "string" ||
    typeof entry.arrayBuffer !== "function"
  ) {
    throw new ApiError(
      400,
      "INVALID_PHOTO",
      "Foto mesin wajib diunggah pada field 'photo'.",
    );
  }

  return entry;
}

export const POST = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID mesin");

  const existing = await findMachineById(id);

  if (!existing) {
    throw new ApiError(404, "MACHINE_NOT_FOUND", "Mesin tidak ditemukan.");
  }

  let form: FormData;

  try {
    form = await request.formData();
  } catch {
    throw new ApiError(
      400,
      "INVALID_FORM_DATA",
      "Body request harus berupa multipart/form-data.",
    );
  }

  const file = readPhoto(form);
  const saved = await saveMachinePhoto({ file, machineId: id });

  try {
    await db
      .update(machines)
      .set({ photoPath: saved.publicPath })
      .where(eq(machines.id, id));
  } catch (error) {
    await deleteStoredFileByPublicPath(saved.publicPath);
    throw error;
  }

  await deleteStoredFileByPublicPath(existing.photoUrl);

  const updated = await findMachineById(id, request);
  return apiSuccess(updated);
});

export const DELETE = apiRoute<RouteContext>(async (request, context) => {
  await requireRole(request, ["admin"]);

  const { id: rawId } = await context.params;
  const id = parseIdParam(rawId, "ID mesin");

  const existing = await findMachineById(id);

  if (!existing) {
    throw new ApiError(404, "MACHINE_NOT_FOUND", "Mesin tidak ditemukan.");
  }

  await db
    .update(machines)
    .set({ photoPath: null })
    .where(eq(machines.id, id));

  await deleteStoredFileByPublicPath(existing.photoUrl);

  return apiSuccess({ id, photoUrl: null });
});

export const OPTIONS = preflight;
