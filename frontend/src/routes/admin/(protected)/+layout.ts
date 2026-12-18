import { error, redirect } from "@sveltejs/kit";
import { ApiError, message, request } from "#lib/http.ts";
import type { Admin } from "#lib/types.ts";
import type { LayoutLoad } from "./$types";
export const load: LayoutLoad = async ({ fetch, depends }) => {
  depends("admin:session");
  try {
    return { admin: (await request<Admin>("/admin/auth/me", { fetch })).data };
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401)
      redirect(303, "/admin/login");
    error(503, message(cause));
  }
};
