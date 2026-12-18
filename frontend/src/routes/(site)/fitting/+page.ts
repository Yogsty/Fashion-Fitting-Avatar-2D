import type { PageLoad } from "./$types";
import { request, message } from "#lib/http.ts";
import type { Dress, PageMeta } from "#lib/types.ts";
export const load: PageLoad = async ({ fetch, url }) => {
  const id = url.searchParams.get("dress");
  const selected = id && /^[1-9]\d*$/.test(id) ? Number(id) : undefined;
  const [items, requested] = await Promise.allSettled([
    request<Dress[], PageMeta>("/dresses?fittingReady=true&limit=12", {
      fetch,
    }),
    selected
      ? request<Dress>("/dresses/" + selected, { fetch })
      : Promise.resolve(null),
  ]);
  return {
    collection: items.status === "fulfilled" ? items.value.data : [],
    collectionMeta: items.status === "fulfilled" ? items.value.meta : undefined,
    initial: requested.status === "fulfilled" ? requested.value?.data : null,
    initialError:
      requested.status === "rejected" ? message(requested.reason) : "",
    collectionError: items.status === "rejected" ? message(items.reason) : "",
  };
};
