import type { PageLoad } from "./$types";
import { error } from "@sveltejs/kit";
import { categories } from "#lib/catalog.ts";
import { ApiError, message, request } from "#lib/http.ts";
import type {
  AnchorRecord,
  Dress,
  DressImage,
  Measurement,
} from "#lib/types.ts";
export const load: PageLoad = async ({ params, fetch }) => {
  const adding = params.id === "new";
  if (!adding && !/^[1-9]\d*$/.test(params.id))
    error(404, "Gaun tidak ditemukan.");
  const root = "/admin/dresses/" + params.id;
  const opts = { fetch, auth: true };
  try {
    const groups = categories(fetch, true);
    if (adding)
      return {
        dress: null,
        measurements: [],
        images: [],
        anchor: null,
        categories: await groups,
      };
    const [dress, measurements, images, anchor, all] = await Promise.all([
      request<Dress>(root, opts),
      request<Measurement[]>(root + "/measurements", opts),
      request<DressImage[]>(root + "/images", opts),
      request<AnchorRecord>(root + "/anchors", opts).catch((cause) => {
        if (cause instanceof ApiError && cause.status === 404) return null;
        throw cause;
      }),
      groups,
    ]);
    return {
      dress: dress.data,
      measurements: measurements.data,
      images: images.data,
      anchor: anchor?.data ?? null,
      categories: all,
    };
  } catch (cause) {
    error(
      cause instanceof ApiError && cause.status === 404 ? 404 : 503,
      message(cause),
    );
  }
};
