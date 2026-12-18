import { ApiError, message, request } from "./http";
import type { DressImage } from "./types";

export function validateDressImage(file: File, type?: DressImage["imageType"]) {
  if (
    file.size === 0 ||
    file.size > 8 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  ) {
    return "Pilih gambar JPG, PNG, atau WebP yang berisi data dan berukuran maksimal 8 MB.";
  }
  if (type === "fitting" && file.type === "image/jpeg") {
    return "Aset fitting wajib PNG atau WebP transparan.";
  }
}

export function uploadDressImage(
  dressId: number,
  file: File,
  type: DressImage["imageType"],
  { primary, replaceId }: { primary: boolean; replaceId?: number },
) {
  const body = new FormData();
  body.set("file", file);
  body.set("imageType", type);
  if (primary) body.set("isPrimary", "true");
  if (replaceId !== undefined) body.set("replaceImageId", String(replaceId));

  return request<DressImage>(`/admin/dresses/${dressId}/images`, {
    method: "POST",
    body,
    auth: true,
  });
}

export function dressImageError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === "STORAGE_UNAVAILABLE") {
      return "Penyimpanan gambar sedang tidak tersedia. Coba unggah ulang.";
    }
    if (error.code === "INVALID_IMAGE") {
      return "Gunakan gambar statis berukuran 64–4096 piksel. Aset fitting harus PNG atau WebP dengan piksel transparan.";
    }
  }
  return message(error);
}
