import { createHash, randomBytes } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { db, dayMs, env } from "../config";
import { HttpError, limit, ok } from "../http";

export const adminCookie = "vff_admin";
const anonymousCookie = "vff_session";
const cookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE ?? env.NODE_ENV === "production",
  sameSite: env.COOKIE_SAME_SITE,
};
export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export function cookieHash(req: Request, name: string) {
  const token: unknown = req.cookies[name];
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token)
    ? hashToken(token)
    : undefined;
}
export function newToken() {
  return randomBytes(32).toString("base64url");
}
export function setCookie(
  res: Response,
  name: string,
  token: string,
  expires: Date,
) {
  res.cookie(name, token, {
    ...cookieOptions,
    path: name === adminCookie ? "/admin" : "/",
    expires,
  });
}
export function clearAdminCookie(res: Response) {
  res.clearCookie(adminCookie, { ...cookieOptions, path: "/admin" });
}
const anonymousSelect = {
  id: true,
  createdAt: true,
  lastActivityAt: true,
  expiresAt: true,
} as const;
async function activeSession(req: Request) {
  const tokenHash = cookieHash(req, anonymousCookie);
  if (!tokenHash) return null;
  return db.anonymousSession.findUnique({
    where: { tokenHash, expiresAt: { gt: new Date() } },
    select: anonymousSelect,
  });
}
export async function requireAnonymous(req: Request) {
  const session = await activeSession(req);
  if (!session)
    throw new HttpError(
      401,
      "SESSION_REQUIRED",
      "An active anonymous session is required",
    );
  await touchSession(session.id);
  return session;
}
function touchSession(id: number) {
  const now = new Date();
  return db.anonymousSession.update({
    where: { id },
    data: { lastActivityAt: now },
    select: anonymousSelect,
  });
}
export const sessionRoutes = Router();
sessionRoutes.post("/", limit(60), async (req, res) => {
  const existing = await activeSession(req);
  if (existing) {
    ok(res, "Session reused", await touchSession(existing.id));
    return;
  }
  const token = newToken();
  const expiresAt = new Date(
    Date.now() + env.ANONYMOUS_SESSION_MAX_AGE_HOURS * 3_600_000,
  );
  const session = await db.anonymousSession.create({
    data: { tokenHash: hashToken(token), expiresAt },
    select: anonymousSelect,
  });
  setCookie(res, anonymousCookie, token, expiresAt);
  ok(res, "Session created", session, 201);
});
sessionRoutes.get("/current", async (req, res) => {
  const session = await requireAnonymous(req);
  ok(res, "Session retrieved", session);
});

export async function pruneExpired() {
  const now = new Date();
  const cutoff = new Date(now.getTime() - env.RETENTION_DAYS * dayMs);
  await db.$transaction([
    db.adminSession.deleteMany({
      where: {
        OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }],
      },
    }),
    db.fittingEvent.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    db.recommendationLog.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    db.anonymousSession.deleteMany({
      where: { expiresAt: { lte: now }, lastActivityAt: { lt: cutoff } },
    }),
  ]);
}
