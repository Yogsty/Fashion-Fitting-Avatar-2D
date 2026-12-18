import { hash, verify } from "argon2";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { db, env } from "../config";
import { HttpError, limit, ok } from "../http";
import {
  adminCookie,
  clearAdminCookie,
  cookieHash,
  hashToken,
  newToken,
  setCookie,
} from "./sessions";

const password = z.string().min(1).max(128);
export const newPassword = password.min(12);
export const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.-]{3,64}$/);
const adminSelect = {
  id: true,
  name: true,
  username: true,
  status: true,
} as const;
const invalidCredentials = () =>
  new HttpError(401, "INVALID_CREDENTIALS", "Invalid username or password");
let fallbackHash: Promise<string> | undefined;

export const login: RequestHandler = async (req, res) => {
  const input = z.strictObject({ username, password }).parse(req.body);
  const admin = await db.admin.findUnique({
    where: { username: input.username },
  });
  const passwordHash =
    admin?.passwordHash ?? (await (fallbackHash ??= hash(newToken())));
  if (
    !(await verify(passwordHash, input.password)) ||
    admin?.status !== "active"
  )
    throw invalidCredentials();
  const token = newToken();
  const expiresAt = new Date(
    Date.now() + env.ADMIN_SESSION_MAX_AGE_HOURS * 3_600_000,
  );
  const previous = cookieHash(req, adminCookie);
  const profile = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM admins WHERE id = ${admin.id} FOR UPDATE`;
    const current = await tx.admin.findUnique({ where: { id: admin.id } });
    if (current?.status !== "active" || current.passwordHash !== passwordHash)
      throw invalidCredentials();
    if (previous)
      await tx.adminSession.updateMany({
        where: { tokenHash: previous, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    await tx.adminSession.create({
      data: { adminId: admin.id, tokenHash: hashToken(token), expiresAt },
    });
    return tx.admin.findUniqueOrThrow({
      where: { id: admin.id },
      select: adminSelect,
    });
  });
  setCookie(res, adminCookie, token, expiresAt);
  ok(res, "Logged in", profile);
};

export const requireAdmin: RequestHandler = async (req, res, next) => {
  const tokenHash = cookieHash(req, adminCookie);
  const session =
    tokenHash &&
    (await db.adminSession.findUnique({
      where: {
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        admin: { status: "active" },
      },
      select: { id: true, admin: { select: adminSelect } },
    }));
  if (!session)
    throw new HttpError(
      401,
      "ADMIN_AUTH_REQUIRED",
      "Admin authentication required",
    );
  res.locals.adminSession = session;
  next();
};

export const authRoutes = Router();
authRoutes.get("/me", (_req, res) => {
  ok(res, "Admin retrieved", res.locals.adminSession.admin);
});
authRoutes.post("/logout", async (_req, res) => {
  await db.adminSession.updateMany({
    where: { id: res.locals.adminSession.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  clearAdminCookie(res);
  ok(res, "Logged out", null);
});
authRoutes.patch("/password", limit(6, 900_000), async (req, res) => {
  const input = z
    .strictObject({ currentPassword: password, newPassword })
    .parse(req.body);
  const id: number = res.locals.adminSession.admin.id;
  const admin = await db.admin.findUniqueOrThrow({ where: { id } });
  if (!(await verify(admin.passwordHash, input.currentPassword)))
    throw invalidCredentials();
  const passwordHash = await hash(input.newPassword);
  await db.$transaction([
    db.admin.update({
      where: { id, status: "active", passwordHash: admin.passwordHash },
      data: { passwordHash },
    }),
    db.adminSession.updateMany({
      where: { adminId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  clearAdminCookie(res);
  ok(res, "Password changed", null);
});
