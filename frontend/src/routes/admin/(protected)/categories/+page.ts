import type { PageLoad } from "./$types";
import { categories } from "#lib/catalog.ts";
import { message } from "#lib/http.ts";
export const load: PageLoad = async ({ fetch }) => {
  try {
    return { items: await categories(fetch, true), error: "" };
  } catch (error) {
    return { items: [], error: message(error) };
  }
};
