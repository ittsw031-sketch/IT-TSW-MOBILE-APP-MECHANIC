import { requireAuth } from "@/lib/auth";
import { apiRoute, apiSuccess, preflight } from "@/lib/http";

export const GET = apiRoute(async (request) => {
  const user = await requireAuth(request);
  return apiSuccess({ user });
});

export const OPTIONS = preflight;
