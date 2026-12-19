import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
const bool = z.enum(["true", "false"]).transform((value) => value === "true");
const int = (min, max, fallback) =>
  z.coerce.number().int().min(min).max(max).default(fallback);
export const env = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: int(1, 65535, 5000),
    DATABASE_URL: z.url().startsWith("mysql://"),
    FRONTEND_ORIGIN: z
      .url()
      .refine(
        (value) =>
          /^https?:$/.test(new URL(value).protocol) &&
          new URL(value).origin === value,
      ),
    COOKIE_SECURE: bool.optional(),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
    TRUST_PROXY_HOPS: int(0, 10, 0),
    ADMIN_SESSION_MAX_AGE_HOURS: int(1, 168, 8),
    ANONYMOUS_SESSION_MAX_AGE_HOURS: int(1, 168, 24),
    RETENTION_DAYS: int(1, 365, 90),
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),
    RECOMMENDATION_COMPATIBILITY_WEIGHT: z.coerce
      .number()
      .gt(0)
      .max(1)
      .default(0.7),
    RECOMMENDATION_POPULARITY_WEIGHT: z.coerce
      .number()
      .min(0)
      .max(1)
      .default(0.3),
    POPULARITY_WINDOW_DAYS: int(1, 365, 30),
  })
  .refine(
    (value) =>
      Math.abs(
        value.RECOMMENDATION_COMPATIBILITY_WEIGHT +
          value.RECOMMENDATION_POPULARITY_WEIGHT -
          1,
      ) < 1e-9,
    "Recommendation weights must sum to 1",
  )
  .refine(
    (value) =>
      value.RETENTION_DAYS >= value.POPULARITY_WINDOW_DAYS &&
      value.RETENTION_DAYS * 24 >= value.ANONYMOUS_SESSION_MAX_AGE_HOURS,
    "Retention must cover the popularity window and anonymous session lifetime",
  )
  .refine(
    (value) =>
      ![
        value.CLOUDINARY_CLOUD_NAME,
        value.CLOUDINARY_API_KEY,
        value.CLOUDINARY_API_SECRET,
      ].some(Boolean) ||
      Boolean(
        value.CLOUDINARY_CLOUD_NAME &&
        value.CLOUDINARY_API_KEY &&
        value.CLOUDINARY_API_SECRET,
      ),
    "Set all three Cloudinary credentials",
  )
  .refine(
    (value) =>
      (value.NODE_ENV !== "production" || value.COOKIE_SECURE !== false) &&
      (value.COOKIE_SAME_SITE !== "none" ||
        (value.COOKIE_SECURE ?? value.NODE_ENV === "production")),
    "Secure cookies required in production or with SameSite=None",
  )
  .parse(process.env);
export const db = new PrismaClient({
  adapter: new PrismaMariaDb(env.DATABASE_URL),
});
export const dayMs = 86_400_000;
export function logError(event, error) {
  console.error(
    JSON.stringify({
      level: "error",
      event,
      type: error instanceof Error ? error.name : typeof error,
      code: typeof error?.code === "string" ? error.code : undefined,
    }),
  );
}
