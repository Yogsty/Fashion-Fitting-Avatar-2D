import type { PageLoad } from "./$types";
import { analytics } from "#lib/admin.ts";
import { message } from "#lib/http.ts";
export const load: PageLoad = async ({ fetch }) => {
  try {
    return { stats: await analytics(fetch), error: "" };
  } catch (error) {
    return { stats: null, error: message(error) };
  }
};
