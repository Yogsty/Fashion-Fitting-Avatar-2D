import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db, env } from "../config";
import { limit, ok } from "../http";
import { uniquePopularity, popularityPeriod } from "./analytics";
import { bodyFields } from "./avatar";
import { catalogImages, publicDress, readyDress } from "./catalog";
import { bodyFitSchema } from "./fitting";
import { requireAnonymous } from "./sessions";

const inputSchema = z.strictObject({
  ...bodyFields,
  categoryId: z.number().int().positive().max(2147483647).optional(),
  heightCm: z.number().min(120).max(220).optional(),
  weightKg: z.number().min(30).max(250).optional(),
  limit: z.number().int().min(1).max(50).default(12),
});
type Body = z.infer<typeof inputSchema>;
type BodyFit = z.infer<typeof bodyFitSchema>;
type Dimension = "bust" | "waist" | "hip";
type FitStatus =
  | "compatible"
  | "potentially_compatible"
  | "incompatible"
  | "insufficient_data";

export function scoreSize(
  body: Pick<Body, "bustCm" | "waistCm" | "hipCm">,
  fit: BodyFit,
  garment: Pick<Body, "bustCm" | "waistCm" | "hipCm">,
) {
  const weights = { bust: 0.5, waist: 0.3, hip: 0.2 };
  const dimensionsUsed: Dimension[] = [];
  const limitations: string[] = [];
  let weighted = 0;
  let totalWeight = 0;
  let incompatible = false;
  let withinToleranceOnly = false;
  for (const dimension of ["bust", "waist", "hip"] as const) {
    const value = body[`${dimension}Cm`];
    const range = fit[dimension];
    const circumference = garment[`${dimension}Cm`];
    if (value == null || !range || circumference == null) {
      limitations.push(
        value == null
          ? dimension + "_not_provided"
          : dimension + "_fit_data_missing",
      );
      continue;
    }
    const weight = weights[dimension];
    const distance = Math.max(range.minCm - value, value - range.maxCm, 0);
    const beyond = value > circumference + 1e-8 || distance > range.toleranceCm;
    dimensionsUsed.push(dimension);
    totalWeight += weight;
    incompatible ||= beyond;
    withinToleranceOnly ||= distance > 0;
    const score = beyond
      ? 0
      : distance === 0
        ? 1
        : 1 - (0.5 * distance) / range.toleranceCm;
    weighted += weight * score;
  }
  const status: FitStatus = incompatible
    ? "incompatible"
    : !dimensionsUsed.includes("bust")
      ? "insufficient_data"
      : limitations.length || withinToleranceOnly
        ? "potentially_compatible"
        : "compatible";
  return {
    status,
    compatibilityScore: totalWeight ? weighted / totalWeight : 0,
    dimensionsUsed,
    limitations,
  };
}
export function popularityScore(count: number, max: number) {
  return max > 0 ? count / max : 0;
}
export function hybridScore(
  compatibility: number,
  popularity: number,
  alpha: number,
  beta: number,
) {
  return alpha * compatibility + beta * popularity;
}
const algorithmVersion = "hybrid-1";
export const recommendationRoutes = Router();
recommendationRoutes.post("/", limit(30), async (req, res) => {
  const input = inputSchema.parse(req.body);
  const { id: sessionId } = await requireAnonymous(req);
  const [rows, popularity] = await Promise.all([
    db.dress.findMany({
      where: {
        ...publicDress,
        ...readyDress,
        categoryId: input.categoryId,
        measurements: { some: { bustCm: { gte: input.bustCm } } },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        images: { ...catalogImages, take: 1 },
        measurements: {
          where: { bustCm: { gte: input.bustCm } },
          select: {
            id: true,
            sizeLabel: true,
            bustCm: true,
            waistCm: true,
            hipCm: true,
            bodyFit: true,
          },
        },
      },
    }),
    uniquePopularity(popularityPeriod(), true),
  ]);
  const counts = new Map(
    popularity.map((row) => [row.dressId, row.uniqueFittingSessions]),
  );
  const maximum = popularity[0]?.uniqueFittingSessions ?? 0;
  const weights = {
    compatibility: maximum ? env.RECOMMENDATION_COMPATIBILITY_WEIGHT : 1,
    popularity: maximum ? env.RECOMMENDATION_POPULARITY_WEIGHT : 0,
  };
  const results = rows
    .flatMap(({ measurements, images, ...dress }) => {
      const best = measurements
        .flatMap(({ bodyFit, ...measurement }) => {
          const fit = bodyFitSchema.safeParse(bodyFit);
          if (!fit.success) return [];
          const score = scoreSize(input, fit.data, measurement);
          return score.status === "compatible" ||
            score.status === "potentially_compatible"
            ? [{ ...score, measurement }]
            : [];
        })
        .sort(
          (a, b) =>
            b.compatibilityScore - a.compatibilityScore ||
            b.dimensionsUsed.length - a.dimensionsUsed.length ||
            a.measurement.id - b.measurement.id,
        )[0];
      if (!best) return [];
      const popularity = popularityScore(counts.get(dress.id) ?? 0, maximum);
      return [
        {
          ...dress,
          ...best,
          catalogImage: images[0] ?? null,
          popularityScore: popularity,
          finalScore: hybridScore(
            best.compatibilityScore,
            popularity,
            weights.compatibility,
            weights.popularity,
          ),
          reason:
            best.status === "compatible"
              ? "All measured dimensions are in the supported range"
              : "Available dimensions meet size eligibility with tolerance or incomplete data",
        },
      ];
    })
    .sort(
      (a, b) =>
        b.finalScore - a.finalScore ||
        b.compatibilityScore - a.compatibilityScore ||
        a.id - b.id,
    )
    .slice(0, input.limit)
    .map((item, index) => ({ ...item, rank: index + 1 }));
  const recommendationBatchId = results.length ? randomUUID() : null;
  if (recommendationBatchId) {
    await db.recommendationLog.createMany({
      data: results.map((result) => ({
        recommendationBatchId,
        algorithmVersion,
        sessionId,
        dressId: result.id,
        dressMeasurementId: result.measurement.id,
        rank: result.rank,
        finalScore: result.finalScore,
        popularityScore: result.popularityScore,
        compatibilityScore: result.compatibilityScore,
      })),
    });
  }
  ok(res, "Recommendations generated", results, 200, {
    recommendationBatchId,
    algorithmVersion,
    popularityAvailable: maximum > 0,
    popularityWindowDays: env.POPULARITY_WINDOW_DAYS,
    weights,
  });
});
