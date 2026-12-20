import { Router } from "express";
import { z } from "zod";
import { db, env } from "../config.js";
import { ok, HttpError, limit } from "../http.js";
import { requireAnonymous } from "./sessions.js";
export const feedbackRoutes = Router();
feedbackRoutes.post("/", limit(30), async (req, res) => {
  const rating = z.number().int().min(1).max(3).optional();
  const input = z
    .strictObject({
      dressId: z.number().int().positive(),
      measurementId: z.number().int().positive().optional(),
      recommendationBatchId: z.uuid().optional(),
      contextKey: z.string().min(8).max(64),
      visual: rating,
      relevance: rating,
      interest: rating,
    })
    .refine((v) => v.visual || v.relevance || v.interest)
    .parse(req.body);
  const sessionId = (await requireAnonymous(req)).id;
  const result = await db.$transaction(async (tx) => {
    const dress = await tx.dress.findUnique({
      where: {
        id: input.dressId,
        status: "active",
        category: { status: "active" },
      },
    });
    if (!dress) throw new HttpError(404, "NOT_FOUND", "Dress unavailable");
    if (
      input.measurementId &&
      !(await tx.dressMeasurement.findUnique({
        where: { id: input.measurementId, dressId: input.dressId },
      }))
    )
      throw new HttpError(422, "INVALID_SIZE", "Invalid measurement");
    if (
      input.recommendationBatchId &&
      !(await tx.recommendationLog.findFirst({
        where: {
          sessionId,
          dressId: input.dressId,
          recommendationBatchId: input.recommendationBatchId,
        },
      }))
    )
      throw new HttpError(422, "INVALID_BATCH", "Invalid recommendation batch");
    const data = { ...input, sessionId, algorithmVersion: "hybrid-2" };
    return tx.customerFeedback.upsert({
      where: {
        sessionId_dressId_contextKey: {
          sessionId,
          dressId: input.dressId,
          contextKey: input.contextKey,
        },
      },
      create: data,
      update: {
        visual: input.visual,
        relevance: input.relevance,
        interest: input.interest,
      },
    });
  });
  ok(res, "Feedback tersimpan", { id: result.id });
});
const types = ["catalog", "activity", "recommendations"];
const columns = {
  catalog: [
    "dress_id",
    "dress_name",
    "category_id",
    "category",
    "status",
    "silhouette",
    "measurement_id",
    "size_label",
    "bust_cm",
    "waist_cm",
    "hip_cm",
    "length_cm",
    "shoulder_cm",
    "sleeve_cm",
    ...["bust", "waist", "hip"].flatMap((k) =>
      ["minCm", "maxCm", "easeCm", "toleranceCm"].map((v) => k + "_" + v),
    ),
  ],
  activity: [
    "record_type",
    "record_id",
    "session_id",
    "dress_id",
    "dress_name",
    "category",
    "event_type",
    "source",
    "event_action",
    "created_at",
    "completed",
    "recommendation_batch_id",
    "measurement_id",
    "visual",
    "relevance",
    "interest",
    "algorithm_version",
  ],
  recommendations: [
    "record_id",
    "recommendation_batch_id",
    "session_id",
    "dress_id",
    "measurement_id",
    "size_label",
    "compatibility_score",
    "popularity_score",
    "final_score",
    "rank",
    "algorithm_version",
    "created_at",
    "status",
    "dimension_scores",
    "measurement_sources",
    "actual_count",
    "weights",
    "feedback_relevance",
  ],
};
function dates(query) {
  const values = z
    .object({
      startDate: z.iso.date().optional(),
      endDate: z.iso.date().optional(),
    })
    .parse(query);
  const start = values.startDate ? new Date(values.startDate) : undefined;
  const end = values.endDate
    ? new Date(Date.parse(values.endDate) + 86400000)
    : undefined;
  if (start && end && start >= end)
    throw new HttpError(422, "INVALID_PERIOD", "Invalid date range");
  return start || end ? { gte: start, lt: end } : undefined;
}
export async function datasetRows(
  type,
  query,
  preview = false,
  offset = 0,
  batchSize,
) {
  const createdAt = type === "catalog" ? undefined : dates(query);
  const take = preview ? 10 : batchSize;
  if (type === "catalog") {
    const dresses = await db.dress.findMany({
      include: { category: true, measurements: true },
      orderBy: { id: "asc" },
      take,
      skip: offset,
    });
    return dresses.flatMap((d) =>
      (d.measurements.length ? d.measurements : [null]).map((m) =>
        Object.fromEntries(
          columns.catalog.map((k, i) => [
            k,
            [
              d.id,
              d.name,
              d.categoryId,
              d.category.name,
              d.status,
              d.silhouette,
              m?.id,
              m?.sizeLabel,
              m?.bustCm,
              m?.waistCm,
              m?.hipCm,
              m?.lengthCm,
              m?.shoulderCm,
              m?.sleeveCm,
              ...["bust", "waist", "hip"].flatMap((key) =>
                ["minCm", "maxCm", "easeCm", "toleranceCm"].map(
                  (v) => m?.bodyFit?.[key]?.[v],
                ),
              ),
            ][i] ?? null,
          ]),
        ),
      ),
    );
  }
  if (type === "activity") {
    const [events, feedback] = await Promise.all([
      db.fittingEvent.findMany({
        where: { createdAt },
        include: { dress: { include: { category: true } } },
        orderBy: { id: "asc" },
        take,
        skip: offset,
      }),
      db.customerFeedback.findMany({
        include: { dress: { include: { category: true } } },
        where: { createdAt },
        orderBy: { id: "asc" },
        take,
        skip: offset,
      }),
    ]);
    return [
      ...events.map((e) => ({
        record_type: "event",
        record_id: e.id,
        session_id: "session-" + e.sessionId,
        dress_id: e.dressId,
        dress_name: e.dress.name,
        category: e.dress.category.name,
        event_type: e.eventType,
        source: e.metadata?.source,
        event_action: e.metadata?.action,
        created_at: e.createdAt,
        completed: e.eventType === "fitting_completed",
        recommendation_batch_id: e.metadata?.recommendationBatchId,
      })),
      ...feedback.map((f) => ({
        record_type: "feedback",
        dress_name: f.dress.name,
        category: f.dress.category.name,
        record_id: f.id,
        session_id: "session-" + f.sessionId,
        dress_id: f.dressId,
        measurement_id: f.measurementId,
        recommendation_batch_id: f.recommendationBatchId,
        visual: f.visual,
        relevance: f.relevance,
        interest: f.interest,
        created_at: f.updatedAt,
        algorithm_version: f.algorithmVersion,
      })),
    ];
  }
  const rows = await db.recommendationLog.findMany({
    where: { createdAt },
    orderBy: { id: "asc" },
    take,
    skip: offset,
  });
  const feedback = await db.customerFeedback.findMany({
    where: {
      recommendationBatchId: {
        in: [...new Set(rows.map((r) => r.recommendationBatchId))],
      },
    },
  });
  return rows.map((r) => ({
    record_id: r.id,
    recommendation_batch_id: r.recommendationBatchId,
    session_id: "session-" + r.sessionId,
    dress_id: r.dressId,
    measurement_id: r.dressMeasurementId,
    size_label: r.metadata?.sizeLabel,
    compatibility_score: r.compatibilityScore,
    popularity_score: r.popularityScore,
    final_score: r.finalScore,
    rank: r.rank,
    algorithm_version: r.algorithmVersion,
    created_at: r.createdAt,
    status: r.metadata?.status,
    dimension_scores: r.metadata?.dimensionScores,
    measurement_sources: r.metadata?.measurementSources,
    actual_count: r.metadata?.actualCount,
    weights: r.metadata?.weights,
    feedback_relevance: feedback.find(
      (f) =>
        f.sessionId === r.sessionId &&
        f.dressId === r.dressId &&
        f.recommendationBatchId === r.recommendationBatchId,
    )?.relevance,
  }));
}
export function csvCell(value) {
  let text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === "object" && value !== null
        ? JSON.stringify(value)
        : String(value ?? "");
  if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export const datasetRoutes = Router();
datasetRoutes.get("/", async (req, res) => {
  const createdAt = dates(req.query);
  const [catalog, emptyDresses, events, feedback, recommendations] =
    await Promise.all([
      db.dressMeasurement.count(),
      db.dress.count({ where: { measurements: { none: {} } } }),
      db.fittingEvent.count({ where: { createdAt } }),
      db.customerFeedback.count({ where: { createdAt } }),
      db.recommendationLog.count({ where: { createdAt } }),
    ]);
  ok(res, "Datasets available", [
    { type: "catalog", count: catalog + emptyDresses },
    { type: "activity", count: events + feedback },
    { type: "recommendations", count: recommendations },
  ]);
});
datasetRoutes.get("/:type/export", async (req, res) => {
  const type = z.enum(types).parse(req.params.type);
  dates(req.query);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="beauty-glam-${type}.csv"`,
  );
  res.write("\uFEFF" + columns[type].map(csvCell).join(","));
  for (let offset = 0; !res.destroyed; offset += 500) {
    const rows = await datasetRows(type, req.query, false, offset, 500);
    if (!rows.length) break;
    for (const row of rows) {
      if (
        !res.write("\r\n" + columns[type].map((k) => csvCell(row[k])).join(","))
      )
        await new Promise((resolve) => {
          const done = () => {
            res.off("drain", done);
            res.off("close", done);
            resolve();
          };
          res.once("drain", done);
          res.once("close", done);
        });
      if (res.destroyed) break;
    }
  }
  res.end();
});
datasetRoutes.get("/:type", async (req, res) => {
  const type = z.enum(types).parse(req.params.type);
  ok(res, "Dataset preview", {
    columns: columns[type],
    rows: await datasetRows(type, req.query, true),
  });
});
export const preferenceRoutes = Router();
preferenceRoutes.get("/preferences", async (req, res) => {
  const createdAt = dates(req.query) ?? {
    gte: new Date(Date.now() - env.POPULARITY_WINDOW_DAYS * 86400000),
    lt: new Date(),
  };
  const [feedback, events, recommendations] = await Promise.all([
    db.customerFeedback.findMany({ where: { createdAt } }),
    db.fittingEvent.findMany({
      where: { createdAt },
      select: {
        sessionId: true,
        dressId: true,
        eventType: true,
        metadata: true,
        dress: { select: { category: { select: { name: true } } } },
      },
    }),
    db.recommendationLog.findMany({
      where: { createdAt },
      select: {
        sessionId: true,
        dressId: true,
        recommendationBatchId: true,
        metadata: true,
      },
    }),
  ]);
  const counts = {};
  for (const e of events)
    if (e.eventType === "product_selected")
      counts[e.dress.category.name] = (counts[e.dress.category.name] ?? 0) + 1;
  const started = events.filter(
    (e) => e.eventType === "fitting_started",
  ).length;
  const completed = events.filter(
    (e) => e.eventType === "fitting_completed",
  ).length;
  const accepted = new Set(
    events
      .filter(
        (e) =>
          e.eventType === "product_selected" &&
          e.metadata?.source === "recommendation",
      )
      .map(
        (e) =>
          `${e.sessionId}:${e.dressId}:${e.metadata.recommendationBatchId}`,
      ),
  );
  const eligible = recommendations.filter((r) =>
    accepted.has(`${r.sessionId}:${r.dressId}:${r.recommendationBatchId}`),
  );
  const ratings = {
      visual: [0, 0, 0],
      relevance: [0, 0, 0],
      interest: [0, 0, 0],
    },
    sizes = {};
  for (const f of feedback)
    for (const key of Object.keys(ratings))
      if (f[key]) ratings[key][f[key] - 1]++;
  for (const r of recommendations)
    if (r.metadata?.sizeLabel)
      sizes[r.metadata.sizeLabel] = (sizes[r.metadata.sizeLabel] ?? 0) + 1;
  ok(res, "Preferences retrieved", {
    categories: counts,
    ratings,
    sizes,
    started,
    completed,
    completionRate: started ? completed / started : null,
    accepted: eligible.length,
    recommendationResults: recommendations.length,
    acceptanceRate: recommendations.length
      ? eligible.length / recommendations.length
      : null,
  });
});
