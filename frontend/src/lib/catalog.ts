import { query, request } from "./http";
import type { Category, Dress, PageMeta } from "./types";
export const sorts = [
  { value: "createdAt:desc", label: "Terbaru" },
  { value: "createdAt:asc", label: "Terlama" },
  { value: "name:asc", label: "Nama A–Z" },
  { value: "name:desc", label: "Nama Z–A" },
];
export function catalogFilters(params: URLSearchParams) {
  const sort =
    [...sorts, { value: "updatedAt:desc", label: "Terakhir diubah" }].find(
      (item) => item.value === params.get("sort"),
    )?.value ?? sorts[0].value;
  const number = (entry: string | null, max: number) => {
    const value = Number(entry);
    return Number.isInteger(value) && value > 0 && value <= max
      ? value
      : undefined;
  };
  return {
    search: (params.get("search") ?? "").trim().slice(0, 120),
    categoryId: number(params.get("categoryId"), 2147483647),
    page: number(params.get("page"), 100000) ?? 1,
    sort,
    fittingReady: ["true", "false"].includes(params.get("fittingReady") ?? "")
      ? (params.get("fittingReady") ?? "")
      : "",
    status: ["active", "draft", "inactive"].includes(params.get("status") ?? "")
      ? (params.get("status") ?? "")
      : "",
  };
}
export function dresses(
  filters: ReturnType<typeof catalogFilters>,
  fetch?: typeof globalThis.fetch,
  admin = false,
) {
  const [sortBy, sortOrder] = filters.sort.split(":");
  return request<Dress[], PageMeta>(
    (admin ? "/admin" : "") +
      "/dresses" +
      query({
        search: filters.search,
        categoryId: filters.categoryId,
        page: filters.page,
        limit: 12,
        sortBy,
        sortOrder,
        fittingReady: filters.fittingReady,
        status: admin ? filters.status : undefined,
      }),
    { fetch, auth: admin },
  );
}
export async function categories(
  fetch?: typeof globalThis.fetch,
  admin = false,
) {
  const endpoint = admin ? "/admin/categories" : "/categories";
  const first = await request<Category[], PageMeta>(endpoint + "?limit=100", {
    fetch,
    auth: admin,
  });
  if (first.meta.totalPages <= 1) return first.data;
  const more = await Promise.all(
    Array.from({ length: first.meta.totalPages - 1 }, (_, i) =>
      request<Category[]>(endpoint + query({ limit: 100, page: i + 2 }), {
        fetch,
        auth: admin,
      }),
    ),
  );
  return [...first.data, ...more.flatMap((result) => result.data)];
}
