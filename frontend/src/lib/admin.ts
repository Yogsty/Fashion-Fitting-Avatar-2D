import { query, request } from "./http";
import type {
  Trend,
  overview,
  PopularDress,
  RecommendationStats,
} from "./types";
export async function analytics(
  fetch: typeof globalThis.fetch,
  dates: { startDate?: string; endDate?: string } = {},
  includeRecommendations = false,
) {
  const qs = query(dates);
  const opts = { fetch, auth: true };
  const [summary, trend, popular, recommendations] = await Promise.all([
    request<overview>("/admin/analytics/overview" + qs, opts),
    request<Trend[]>("/admin/analytics/fitting-trends" + qs, opts),
    request<PopularDress[]>(
      "/admin/analytics/popular-dresses" + query({ ...dates, limit: 10 }),
      opts,
    ),
    includeRecommendations
      ? request<RecommendationStats>(
          "/admin/analytics/recommendations" + query({ ...dates, limit: 10 }),
          opts,
        )
      : Promise.resolve(null),
  ]);
  return {
    summary: summary.data,
    trend: trend.data,
    popular: popular.data,
    recommendations: recommendations?.data ?? null,
  };
}
