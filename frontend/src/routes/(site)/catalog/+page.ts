import type { PageLoad } from "./$types";
import { catalogFilters, categories, dresses } from "#lib/catalog.ts";
import { message } from "#lib/http.ts";
export const load: PageLoad = async ({ url, fetch }) => {
  const filters = catalogFilters(url.searchParams);
  const [result, groups] = await Promise.allSettled([
    dresses(filters, fetch),
    categories(fetch),
  ]);
  return {
    filters,
    items: result.status === "fulfilled" ? result.value.data : [],
    meta: result.status === "fulfilled" ? result.value.meta : undefined,
    categories: groups.status === "fulfilled" ? groups.value : [],
    error: result.status === "rejected" ? message(result.reason) : "",
    filterError: groups.status === "rejected" ? message(groups.reason) : "",
  };
};
