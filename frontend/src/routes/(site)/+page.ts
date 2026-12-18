import type { PageLoad } from "./$types";
import { request, message } from "#lib/http.ts";
import type { Dress, PopularDress } from "#lib/types.ts";
export const load: PageLoad = async ({ fetch }) => {
  const [collection, popular] = await Promise.allSettled([
    request<Dress[]>("/dresses?limit=4", { fetch }),
    request<PopularDress[]>("/dresses/popular?limit=4", { fetch }),
  ]);
  return {
    dresses: collection.status === "fulfilled" ? collection.value.data : [],
    popular: popular.status === "fulfilled" ? popular.value.data : [],
    error: collection.status === "rejected" ? message(collection.reason) : "",
    popularError: popular.status === "rejected" ? message(popular.reason) : "",
  };
};
