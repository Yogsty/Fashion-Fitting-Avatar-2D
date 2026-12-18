import { Prisma } from "@prisma/client";
import type { ErrorRequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { MulterError } from "multer";
import { z } from "zod";
import { logError } from "./config";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function missing(resource: string): never {
  throw new HttpError(404, "NOT_FOUND", resource + " not found");
}
export function ok(
  res: Response,
  message: string,
  data: unknown,
  status = 200,
  meta?: object,
) {
  return res
    .status(status)
    .json({ success: true, message, data, ...(meta && { meta }) });
}
export const id = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.number().int().max(2147483647));
export const pagination = z.object({
  page: id.default(1).refine((value) => value <= 100000),
  limit: id.default(12).refine((value) => value <= 100),
});
export function limit(max: number, windowMs = 60_000) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, "RATE_LIMITED", "Too many requests")),
  });
}
export const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  let failure = new HttpError(500, "INTERNAL_ERROR", "Internal server error");
  let details: object[] | undefined;
  if (error instanceof HttpError) failure = error;
  else if (error instanceof z.ZodError) {
    failure = new HttpError(400, "VALIDATION_ERROR", "Validation failed");
    details = error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
  } else if (error instanceof MulterError) {
    failure = new HttpError(
      error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
      "INVALID_UPLOAD",
      "Invalid multipart upload or size limit exceeded",
    );
  } else if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  ) {
    failure = new HttpError(404, "NOT_FOUND", "Resource not found");
  } else if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    ["P2002", "P2003", "P2034"].includes(error.code)
  ) {
    failure = new HttpError(
      409,
      "CONFLICT",
      "Resource conflicts with existing data or a concurrent change",
    );
  } else if (
    error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P1001", "P1002", "P1017", "P2024"].includes(error.code))
  ) {
    failure = new HttpError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database unavailable",
    );
  } else if (error?.type === "entity.parse.failed") {
    failure = new HttpError(400, "INVALID_JSON", "Malformed JSON");
  } else if (error?.type === "entity.too.large") {
    failure = new HttpError(
      413,
      "BODY_TOO_LARGE",
      "Request body exceeds the size limit",
    );
  } else if (error?.status === 415) {
    failure = new HttpError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Unsupported media type",
    );
  }
  if (failure.status >= 500) logError("request_failure", error);
  res.status(failure.status).json({
    success: false,
    message: failure.message,
    error: { code: failure.code, ...(details && { details }) },
  });
};
