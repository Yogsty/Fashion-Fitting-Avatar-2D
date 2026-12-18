import {
  PUBLIC_BACKEND_URL,
  PUBLIC_BRAND_CONTACT,
  PUBLIC_BRAND_NAME,
} from "$app/env/public";
import { browser } from "$app/env";
export const backend = PUBLIC_BACKEND_URL.replace(/\/+$/, "");
export const brand = { name: PUBLIC_BRAND_NAME, contact: PUBLIC_BRAND_CONTACT };
type Detail = { field: string; message: string };
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "",
    public details: Detail[] = [],
  ) {
    super(message);
  }
}
export async function request<T, M = unknown>(
  path: string,
  opts: {
    method?: string;
    body?: unknown;
    fetch?: typeof fetch;
    signal?: AbortSignal;
    auth?: boolean;
  } = {},
) {
  const method = opts.method ?? "GET";
  const headers = new Headers();
  const multipart = opts.body instanceof FormData;
  if (method !== "GET") headers.set("X-CSRF-Protection", "1");
  if (opts.body !== undefined && !multipart)
    headers.set("Content-Type", "application/json");
  const timeout = AbortSignal.timeout(multipart ? 45000 : 15000);
  let response: Response;
  try {
    response = await (opts.fetch ?? fetch)(backend + path, {
      method,
      headers,
      credentials: browser ? "include" : "omit",
      signal: opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout,
      body: multipart ? (opts.body as FormData) : JSON.stringify(opts.body),
    });
  } catch (error) {
    if (opts.signal?.aborted) throw error;
    throw new ApiError(
      0,
      timeout.aborted
        ? "Permintaan terlalu lama. Coba lagi."
        : "Backend tidak dapat dihubungi.",
    );
  }
  if (response.status === 204) return { data: null as T, meta: undefined as M };
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    if (response.status === 401 && opts.auth && browser)
      window.location.assign("/admin/login");
    const messages: Record<number, string> = {
      401: "Sesi berakhir atau kredensial salah.",
      403: "Akses ditolak. Periksa konfigurasi origin.",
      404: "Data tidak ditemukan.",
      409: "Data berbenturan atau aset fitting belum siap.",
      413: "Ukuran file melebihi batas.",
      429: "Terlalu banyak permintaan. Coba lagi nanti.",
      503: "Layanan sedang tidak tersedia.",
    };
    throw new ApiError(
      response.status,
      response.status < 500 &&
        result?.message &&
        [400, 422].includes(response.status)
        ? result.message
        : (messages[response.status] ?? "Permintaan gagal. Coba lagi."),
      result?.error?.code,
      result?.error?.details,
    );
  }
  return result as { data: T; meta: M };
}
export const message = (error: unknown) =>
  error instanceof ApiError ? error.message : "Terjadi kendala. Coba lagi.";
export function query(
  values: Record<string, string | number | undefined | null>,
): "" | `?${string}` {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== undefined && value !== null && value !== "")
      params.set(key, String(value));
  return params.size ? `?${params}` : "";
}
export function publicImage(url: string, width: number) {
  try {
    const image = new URL(url);
    return image.hostname === "res.cloudinary.com" &&
      image.pathname.includes("/image/upload/v")
      ? url.replace(
          "/image/upload/",
          "/image/upload/c_limit,w_" + width + ",q_auto,f_auto/",
        )
      : url;
  } catch {
    return url;
  }
}
