import { randomUUID } from "node:crypto";
import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import sharp from "sharp";
import { env, logError } from "../config";
import { HttpError } from "../http";

export const uploadLimit = 8 * 1024 * 1024;
const maxPixels = 16_000_000;
const configured = Boolean(env.CLOUDINARY_CLOUD_NAME);
if (configured)
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
function ensureStorage() {
  if (!configured)
    throw new HttpError(
      503,
      "STORAGE_UNAVAILABLE",
      "Image storage is not configured",
    );
}
const invalidImage = () =>
  new HttpError(
    422,
    "INVALID_IMAGE",
    "Use a static JPG, PNG or WebP within size limits. Fitting assets must contain transparent pixels.",
  );

export async function prepareImage(buffer: Buffer, fitting: boolean) {
  const jpeg = buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
  const png = buffer
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp =
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";
  if (
    !(jpeg || png || webp) ||
    (fitting && jpeg) ||
    buffer.length > uploadLimit
  )
    throw invalidImage();
  try {
    const image = sharp(buffer, { limitInputPixels: maxPixels });
    const metadata = await image.metadata();
    if (
      metadata.format !== (png ? "png" : webp ? "webp" : "jpeg") ||
      !metadata.width ||
      !metadata.height ||
      Math.min(metadata.width, metadata.height) < 64 ||
      Math.max(metadata.width, metadata.height) > 4096 ||
      (metadata.pages ?? 1) > 1 ||
      (fitting && (!metadata.hasAlpha || (await image.stats()).isOpaque))
    )
      throw invalidImage();
    return await image
      .rotate()
      .toFormat(metadata.format)
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw invalidImage();
  }
}
export async function removeImage(publicId: string) {
  ensureStorage();
  const response = await cloudinary.uploader.destroy(publicId, {
    invalidate: true,
  });
  if (!["ok", "not found"].includes(response.result))
    throw new Error("Cloudinary deletion failed");
}
export async function cleanupImage(publicId: string) {
  try {
    await removeImage(publicId);
    return true;
  } catch (error) {
    logError("cloudinary_cleanup_failed:" + publicId, error);
    return false;
  }
}
export async function uploadImage(buffer: Buffer, fitting: boolean) {
  const { data, info } = await prepareImage(buffer, fitting);
  ensureStorage();
  const publicId = "fashion-fitting/" + randomUUID();
  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            public_id: publicId,
            resource_type: "image",
            overwrite: false,
            timeout: 15_000,
          },
          (error, response) =>
            error || !response
              ? reject(error ?? new Error("Missing upload metadata"))
              : resolve(response),
        )
        .end(data);
    });
    return {
      imageUrl: result.secure_url,
      storagePublicId: result.public_id,
      width: info.width,
      height: info.height,
    };
  } catch {
    await cleanupImage(publicId);
    throw new HttpError(503, "STORAGE_UNAVAILABLE", "Image upload failed");
  }
}
