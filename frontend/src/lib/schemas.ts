import { z } from "zod";
const required = (min: number, max: number) =>
  z
    .number({ error: "Isi ukuran dalam angka." })
    .min(min, "Minimal " + min + ".")
    .max(max, "Maksimal " + max + ".");
export const bodySchema = z.object({
  heightCm: required(120, 220),
  weightKg: required(30, 250),
  bustCm: required(45, 210).optional(),
  waistCm: required(40, 210).optional(),
  hipCm: required(45, 230).optional(),
});
const slug = z
  .string()
  .trim()
  .max(120)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Gunakan huruf kecil, angka, dan tanda hubung.",
  );
const name = z.string().trim().min(1, "Nama wajib diisi.").max(120);
export const categorySchema = z.object({
  name,
  slug,
  description: z.string().max(5000).nullable(),
  status: z.enum(["active", "inactive"]),
});
export const dressSchema = categorySchema.extend({
  silhouette: z
    .enum(["bodycon", "mermaid", "a_line", "ball_gown", "empire", "loose"])
    .optional(),
  categoryId: z.number().int().positive("Pilih kategori."),
  status: z.enum(["active", "inactive", "draft"]),
});
export const slugify = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const cm = z.number().positive().max(350);
const range = z
  .object({
    minCm: cm,
    maxCm: cm,
    easeCm: z.number().min(0).max(50),
    toleranceCm: z.number().min(0).max(20),
  })
  .refine((r) => r.minCm <= r.maxCm, "Rentang minimum melebihi maksimum.");
export const measurementSchema = z
  .object({
    sizeLabel: z.string().trim().min(1).max(32),
    bustCm: cm,
    waistCm: cm.nullable(),
    hipCm: cm.nullable(),
    lengthCm: cm,
    shoulderCm: cm.nullable(),
    sleeveCm: z.number().min(0).max(150).nullable(),
    bodyFit: z.object({
      bust: range,
      waist: range.nullable(),
      hip: range.nullable(),
    }),
  })
  .superRefine((value, ctx) => {
    for (const key of ["bust", "waist", "hip"] as const) {
      const rule = value.bodyFit[key],
        garment = value[(key + "Cm") as "bustCm" | "waistCm" | "hipCm"];
      if (
        rule &&
        (garment === null || rule.maxCm + rule.easeCm > garment + 1e-8)
      )
        ctx.addIssue({
          code: "custom",
          path: ["bodyFit", key],
          message:
            "Lingkar maksimum + kelonggaran melebihi lingkar gaun (" +
            key +
            ").",
        });
    }
  });
