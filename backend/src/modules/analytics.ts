import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { db, dayMs, env } from "../config";
import { id, ok } from "../http";
import { catalogImages, publicDress, readyDress } from "./catalog";

const dateRange = z.object({
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
});
function period(input: z.infer<typeof dateRange>) {
  const now = new Date();
  const end = input.endDate ? new Date(Date.parse(input.endDate) + dayMs) : now;
  const start = input.startDate
    ? new Date(input.startDate)
    : new Date(end.getTime() - env.POPULARITY_WINDOW_DAYS * dayMs);
  z.number()
    .gt(0)
    .max(366 * dayMs)
    .parse(end.getTime() - start.getTime());
  return { gte: start, lt: end };
}
const topLimit = id.default(12).refine((value) => value <= 100);
type Range = ReturnType<typeof period>;

export async function uniquePopularity(
  range: Range,
  activeOnly: boolean,
  limit?: number,
) {
  const rows = await db.$queryRaw<{ dressId: number; sessions: bigint }[]>`
    SELECT e.dress_id AS dressId, COUNT(DISTINCT e.session_id) AS sessions
    FROM fitting_events e
    JOIN dresses d ON d.id = e.dress_id
    JOIN categories c ON c.id = d.category_id
    WHERE e.event_type = 'fitting_completed' AND e.created_at >= ${range.gte} AND e.created_at < ${range.lt}
      ${activeOnly ? Prisma.sql`AND d.status = 'active' AND c.status = 'active'` : Prisma.empty}
    GROUP BY e.dress_id ORDER BY sessions DESC, dressId ASC
    ${limit === undefined ? Prisma.empty : Prisma.sql`LIMIT ${limit}`}
  `;
  return rows.map((row) => ({
    dressId: row.dressId,
    uniqueFittingSessions: Number(row.sessions),
  }));
}
export function popularityPeriod(): Range {
  return period({});
}
function attachDresses<T extends { dressId: number }>(
  items: T[],
  dresses: { id: number }[],
) {
  const byId = new Map(dresses.map((dress) => [dress.id, dress]));
  return items
    .map((item) => ({ ...item, dress: byId.get(item.dressId) }))
    .filter((item) => item.dress);
}
export const popularRoutes = Router();
popularRoutes.get("/popular", async (req, res) => {
  const { limit } = z.strictObject({ limit: topLimit }).parse(req.query);
  const results = await uniquePopularity(popularityPeriod(), true, limit);
  const dresses = await db.dress.findMany({
    where: {
      ...publicDress,
      id: { in: results.map((result) => result.dressId) },
    },
    select: {
      id: true,
      name: true,
      slug: true,
      categoryId: true,
      images: { ...catalogImages, take: 1 },
    },
  });
  ok(res, "Popular dresses retrieved", attachDresses(results, dresses), 200, {
    windowDays: env.POPULARITY_WINDOW_DAYS,
  });
});

export const analyticsRoutes = Router();
analyticsRoutes.get("/overview", async (req, res) => {
  const createdAt = period(dateRange.strict().parse(req.query));
  const [
    categories,
    dresses,
    activeDresses,
    fittingReadyDresses,
    uniqueSessions,
    eventGroups,
    completed,
    popular,
  ] = await Promise.all([
    db.category.count(),
    db.dress.count(),
    db.dress.count({ where: publicDress }),
    db.dress.count({ where: { ...publicDress, ...readyDress } }),
    db.anonymousSession.count({ where: { createdAt } }),
    db.fittingEvent.groupBy({
      by: ["eventType"],
      where: { createdAt },
      _count: { _all: true },
    }),
    db.$queryRaw<
      { total: bigint }[]
    >`SELECT COUNT(DISTINCT session_id) AS total FROM fitting_events WHERE event_type = 'fitting_completed' AND created_at >= ${createdAt.gte} AND created_at < ${createdAt.lt}`,
    uniquePopularity(createdAt, false, 1),
  ]);
  const eventsByType = Object.fromEntries(
    eventGroups.map((group) => [group.eventType, group._count._all]),
  );
  ok(
    res,
    "Overview retrieved",
    {
      categories,
      dresses,
      activeDresses,
      fittingReadyDresses,
      uniqueSessions,
      eventsByType,
      fittingActivities:
        (eventsByType.fitting_started ?? 0) +
        (eventsByType.fitting_completed ?? 0),
      uniqueCompletedSessions: Number(completed[0].total),
      topDress: popular[0] ?? null,
    },
    200,
    { period: createdAt },
  );
});
analyticsRoutes.get("/popular-dresses", async (req, res) => {
  const { limit, ...dates } = dateRange
    .extend({ limit: topLimit })
    .strict()
    .parse(req.query);
  const createdAt = period(dates);
  const results = await uniquePopularity(createdAt, false, limit);
  const dresses = await db.dress.findMany({
    where: { id: { in: results.map((result) => result.dressId) } },
    select: { id: true, name: true, slug: true, status: true },
  });
  ok(res, "Dress popularity retrieved", attachDresses(results, dresses), 200, {
    period: createdAt,
  });
});
analyticsRoutes.get("/fitting-trends", async (req, res) => {
  const createdAt = period(dateRange.strict().parse(req.query));
  const results = await db.$queryRaw<
    {
      date: string;
      started: bigint;
      completed: bigint;
      uniqueCompletedSessions: bigint;
    }[]
  >`
    SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
      SUM(event_type = 'fitting_started') AS started,
      SUM(event_type = 'fitting_completed') AS completed,
      COUNT(DISTINCT CASE WHEN event_type = 'fitting_completed' THEN session_id END) AS uniqueCompletedSessions
    FROM fitting_events WHERE event_type IN ('fitting_started', 'fitting_completed')
      AND created_at >= ${createdAt.gte} AND created_at < ${createdAt.lt}
    GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d') ORDER BY date
  `;
  ok(
    res,
    "Fitting trends retrieved",
    results.map((row) => ({
      date: row.date,
      started: Number(row.started),
      completed: Number(row.completed),
      uniqueCompletedSessions: Number(row.uniqueCompletedSessions),
    })),
    200,
    { period: createdAt },
  );
});
analyticsRoutes.get("/recommendations", async (req, res) => {
  const { limit, ...dates } = dateRange
    .extend({ limit: topLimit })
    .strict()
    .parse(req.query);
  const createdAt = period(dates);
  const [totals, distribution] = await Promise.all([
    db.$queryRaw<{ totalBatches: bigint; totalResults: bigint }[]>`
      SELECT COUNT(DISTINCT recommendation_batch_id) AS totalBatches, COUNT(*) AS totalResults
      FROM recommendation_logs WHERE created_at >= ${createdAt.gte} AND created_at < ${createdAt.lt}
    `,
    db.recommendationLog.groupBy({
      by: ["dressId"],
      where: { createdAt },
      _count: { dressId: true },
      orderBy: [{ _count: { dressId: "desc" } }, { dressId: "asc" }],
      take: limit,
    }),
  ]);
  const dresses = await db.dress.findMany({
    where: { id: { in: distribution.map((item) => item.dressId) } },
    select: { id: true, name: true },
  });
  ok(
    res,
    "Recommendation analytics retrieved",
    {
      totalBatches: Number(totals[0].totalBatches),
      totalResults: Number(totals[0].totalResults),
      distribution: attachDresses(
        distribution.map((item) => ({
          dressId: item.dressId,
          count: item._count.dressId,
        })),
        dresses,
      ),
    },
    200,
    { period: createdAt },
  );
});
