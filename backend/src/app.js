import cookieParser from "cookie-parser";
import cors from "cors";
import express, { Router } from "express";
import helmet from "helmet";
import { db, env } from "./config.js";
import { errors, HttpError, limit, ok } from "./http.js";
import { analyticsRoutes, popularRoutes } from "./modules/analytics.js";
import { authRoutes, login, requireAdmin } from "./modules/auth.js";
import { avatarRoutes } from "./modules/avatar.js";
import {
  adminCategoryRoutes,
  adminDressRoutes,
  publicCategoryRoutes,
  publicDressRoutes,
} from "./modules/catalog.js";
import {
  dressFittingAdminRoutes,
  eventRoutes,
  fittingRoutes,
} from "./modules/fitting.js";
import { recommendationRoutes } from "./modules/recommendations.js";
import { sessionRoutes } from "./modules/sessions.js";
import {
  feedbackRoutes,
  datasetRoutes,
  preferenceRoutes,
} from "./modules/research.js";
export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY_HOPS);
app.use(helmet());
app.use(
  cors({
    origin: env.FRONTEND_ORIGIN,
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PATCH", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "X-CSRF-Protection"],
  }),
);
app.use(limit(600));
app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    (req.get("X-CSRF-Protection") !== "1" ||
      (req.get("Origin") !== undefined &&
        req.get("Origin") !== env.FRONTEND_ORIGIN))
  ) {
    throw new HttpError(
      403,
      "CSRF_REJECTED",
      "Request origin or CSRF header is invalid",
    );
  }
  next();
});
app.use(express.json({ limit: "32kb" }), cookieParser());
app.get("/health", async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    throw new HttpError(503, "DATABASE_UNAVAILABLE", "Database unavailable");
  }
  ok(res, "Backend and database are available", {
    status: "ok",
    database: "up",
  });
});
app.use("/categories", publicCategoryRoutes);
app.use("/dresses", popularRoutes, fittingRoutes, publicDressRoutes);
app.use("/avatar", avatarRoutes);
app.use("/sessions", sessionRoutes);
app.use("/fitting-events", eventRoutes);
app.use("/recommendations", recommendationRoutes);
app.use("/feedback", feedbackRoutes);
const admin = Router();
admin.post("/auth/login", limit(10, 900_000), login);
admin.use(requireAdmin);
admin.use("/auth", authRoutes);
admin.use("/categories", adminCategoryRoutes);
admin.use("/dresses", adminDressRoutes, dressFittingAdminRoutes);
admin.use("/analytics", analyticsRoutes, preferenceRoutes);
admin.use("/datasets", datasetRoutes);
app.use("/admin", admin);
app.use((_req, _res, next) =>
  next(new HttpError(404, "NOT_FOUND", "Endpoint not found")),
);
app.use(errors);
