import type { PageLoad } from "./$types";
import { error } from "@sveltejs/kit";
import { ApiError, message, request } from "#lib/http.ts";
import type { Dress } from "#lib/types.ts";
export const load: PageLoad = async ({ params, fetch }) => {
  if (!/^[1-9]\d*$/.test(params.id)) error(404, "Gaun tidak ditemukan.");
  try {
    return {
      dress: (await request<Dress>("/dresses/" + params.id, { fetch })).data,
    };
  } catch (cause) {
    error(
      cause instanceof ApiError && cause.status === 404 ? 404 : 503,
      message(cause),
    );
  }
};
