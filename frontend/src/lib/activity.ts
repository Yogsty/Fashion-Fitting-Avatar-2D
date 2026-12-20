import { ApiError, request } from "./http";
type Session = { id: number; expiresAt: string };
type Event =
  "product_view" | "product_selected" | "fitting_started" | "fitting_completed";
let active: Session | undefined;
let pending: Promise<Session> | undefined;
export async function session() {
  if (active && Date.parse(active.expiresAt) > Date.now()) return active;
  pending ??= (async () => {
    const existing = await request<Session>("/sessions/current").catch(
      (error) => {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        return null;
      },
    );
    active =
      existing?.data ??
      (await request<Session>("/sessions", { method: "POST" })).data;
    return active;
  })().finally(() => (pending = undefined));
  return pending;
}
export async function track(
  dressId: number,
  eventType: Event,
  eventKey: string = crypto.randomUUID(),
  startedEventKey?: string,
  metadata?: {
    source?: "catalog" | "wardrobe" | "recommendation";
    recommendationBatchId?: string;
    action?: "impression" | "detail";
  },
) {
  await session();
  try {
    await request("/fitting-events", {
      method: "POST",
      body: { dressId, eventType, eventKey, startedEventKey, metadata },
    });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 0) throw error;
    await request("/fitting-events", {
      method: "POST",
      body: { dressId, eventType, eventKey, startedEventKey, metadata },
    });
  }
  return eventKey;
}
