import type { PageLoad } from "./$types";
import { catalogFilters, categories, dresses } from "#lib/catalog.ts";
import { message } from "#lib/http.ts";
export const load: PageLoad = async ({ url, fetch }) => {
  const filters = catalogFilters(url.searchParams);
  try {
    const [result, groups] = await Promise.all([
      dresses(filters, fetch, true),
      categories(fetch, true),
    ]);
    return {
      filters,
      items: result.data,
      meta: result.meta,
      groups,
      error: "",
    };
  } catch (error) {
    return {
      filters,
      items: [],
      meta: undefined,
      groups: [],
      error: message(error),
    };
  }
};
