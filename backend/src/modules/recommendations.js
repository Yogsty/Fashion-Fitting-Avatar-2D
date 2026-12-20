import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db, env } from "../config.js";
import { limit, ok } from "../http.js";
import { uniquePopularity, popularityPeriod } from "./analytics.js";
import { resolveMeasurements } from "./measurements.js";
import { bodyFields } from "./avatar.js";
import { catalogImages, publicDress, readyDress } from "./catalog.js";
import { bodyFitSchema } from "./fitting.js";
import { requireAnonymous } from "./sessions.js";
const inputSchema = z.strictObject({
  ...bodyFields,
  categoryId: z.number().int().positive().max(2147483647).optional(),
  heightCm: z.number().min(120).max(220).optional(),
  weightKg: z.number().min(30).max(250).optional(),
  limit: z.number().int().min(1).max(50).default(12),
});
export function scoreSize(body, fit, garment, sources = {}) {
  const weights = { bust: 0.5, waist: 0.3, hip: 0.2 };
  const dimensionsUsed = [];
  const limitations = [];
  const dimensionScores = {};
  let actualCount = 0;
  let weighted = 0;
  let totalWeight = 0;
  let incompatible = false;
  let withinToleranceOnly = false;
  for (const dimension of ["bust", "waist", "hip"]) {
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
    const actual = sources[`${dimension}Cm`] !== "estimated";
    if (actual) actualCount++;
    else limitations.push(dimension + "_estimated");
    const weight = weights[dimension] * (actual ? 1 : 0.5);
    const distance = Math.max(range.minCm - value, value - range.maxCm, 0);
    const beyond = value > circumference + 1e-8 || distance > range.toleranceCm;
    dimensionsUsed.push(dimension);
    totalWeight += weight;
    incompatible ||= actual && beyond;
    withinToleranceOnly ||= distance > 0;
    const score = beyond
      ? 0
      : distance === 0
        ? 1
        : 1 - (0.5 * distance) / range.toleranceCm;
    dimensionScores[dimension] = score;
    weighted += weight * score;
  }
  const status = incompatible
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
    dimensionScores,
    actualCount,
    limitations,
  };
}
export function popularityScore(count, max) {
  return max > 0 ? count / max : 0;
}
export function hybridScore(compatibility, popularity, alpha, beta) {
  return alpha * compatibility + beta * popularity;
}
const algorithmVersion = "hybrid-2";
export const recommendationRoutes = Router();
recommendationRoutes.post("/", limit(30), async (req, res) => {
  const input = inputSchema
    .refine(
      (v) => v.bustCm != null || (v.heightCm != null && v.weightKg != null),
      "Provide height and weight or actual bust",
    )
    .parse(req.body);
  const resolved = resolveMeasurements(input);
  const body = resolved.effectiveMeasurements;
  const { id: sessionId } = await requireAnonymous(req);
  const [rows, popularity] = await Promise.all([
    db.dress.findMany({
      where: {
        ...publicDress,
        ...readyDress,
        categoryId: input.categoryId,
        measurements: { some: {} },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        images: { ...catalogImages, take: 1 },
        measurements: {
          where: {},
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
          const score = scoreSize(
            body,
            fit.data,
            measurement,
            resolved.measurementSources,
          );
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
          measurementSources: resolved.measurementSources,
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
              ? "Seluruh ukuran aktual berada dalam rentang gaun."
              : `Ukuran ${best.measurement.sizeLabel}. ${["bust", "waist", "hip"].map((key) => ({ bust: "Dada", waist: "Pinggang", hip: "Pinggul" })[key] + ": " + (resolved.measurementSources[key + "Cm"] === "estimated" ? "estimasi, perlu konfirmasi" : best.dimensionScores[key] === 1 ? "dalam rentang" : "dalam toleransi")).join(". ")}.`,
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
        metadata: {
          dimensionScores: result.dimensionScores,
          measurementSources: resolved.measurementSources,
          actualCount: result.actualCount,
          status: result.status,
          weights,
          sizeLabel: result.measurement.sizeLabel,
        },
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
