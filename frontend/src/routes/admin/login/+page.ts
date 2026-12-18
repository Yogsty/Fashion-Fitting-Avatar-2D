import { redirect } from "@sveltejs/kit";
import { request } from "#lib/http.ts";
import type { Admin } from "#lib/types.ts";
import type { PageLoad } from "./$types";
export const load: PageLoad = async ({ fetch }) => {
  const result = await request<Admin>("/admin/auth/me", { fetch }).catch(
    () => null,
  );
  if (result?.data) redirect(303, "/admin");
};
