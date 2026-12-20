import { Prisma } from "@prisma/client";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { db, logError } from "../config.js";
import { HttpError, id, limit, missing, ok } from "../http.js";
import {
  adminDressTransaction,
  imageFields,
  notReady,
  publicDress,
} from "./catalog.js";
import { requireAnonymous } from "./sessions.js";
import { cleanupImage, uploadImage, uploadLimit } from "./storage.js";
const cm = z.number().gt(0).max(350);
const bodyRange = z
  .strictObject({
    minCm: cm,
    maxCm: cm,
    easeCm: z.number().min(0).max(50),
    toleranceCm: z.number().min(0).max(20),
  })
  .refine((range) => range.minCm <= range.maxCm, {
    path: ["maxCm"],
    message: "Maximum must be at least the minimum",
  });
export const bodyFitSchema = z.strictObject({
  bust: bodyRange,
  waist: bodyRange.nullish(),
  hip: bodyRange.nullish(),
});
const measurementFields = z.strictObject({
  sizeLabel: z.string().trim().min(1).max(32),
  bustCm: cm,
  waistCm: cm.nullish(),
  hipCm: cm.nullish(),
  lengthCm: cm,
  shoulderCm: cm.nullish(),
  sleeveCm: z.number().min(0).max(150).nullish(),
  bodyFit: bodyFitSchema,
});
function validateMeasurement(value) {
  const measurement = measurementFields.parse(value);
  for (const dimension of ["bust", "waist", "hip"]) {
    const range = measurement.bodyFit[dimension];
    const garment = measurement[`${dimension}Cm`];
    if (
      range &&
      (garment == null || range.maxCm + range.easeCm > garment + 1e-8)
    ) {
      throw new HttpError(
        422,
        "INVALID_BODY_RANGE",
        dimension +
          " maximum plus ease must fit within the garment circumference",
      );
    }
  }
  return measurement;
}
const point = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]);
export const anchorInput = z
  .strictObject({
    dressImageId: z.number().int().positive().max(2147483647),
    schemaVersion: z.literal(1),
    coordinateSystem: z.literal("normalized"),
    anchorPoints: z.strictObject({
      neck: point,
      shoulderLeft: point,
      shoulderRight: point,
      bust: point,
      waist: point,
      hip: point,
      hem: point,
      bustLeft: point.optional(),
      bustRight: point.optional(),
      waistLeft: point.optional(),
      waistRight: point.optional(),
      hipLeft: point.optional(),
      hipRight: point.optional(),
    }),
  })
  .refine(
    ({ anchorPoints: p }) => {
      for (const key of ["bust", "waist", "hip"]) {
        const left = p[key + "Left"],
          right = p[key + "Right"];
        if (Boolean(left) !== Boolean(right)) return false;
        if (
          left &&
          (right[0] - left[0] < 0.02 ||
            left[0] >= p[key][0] ||
            right[0] <= p[key][0] ||
            Math.abs(left[1] - p[key][1]) > 0.03 ||
            Math.abs(right[1] - p[key][1]) > 0.03)
        )
          return false;
      }
      const minShoulderY = Math.min(p.shoulderLeft[1], p.shoulderRight[1]);
      const maxShoulderY = Math.max(p.shoulderLeft[1], p.shoulderRight[1]);
      return (
        p.shoulderLeft[0] < p.neck[0] &&
        p.neck[0] < p.shoulderRight[0] &&
        p.shoulderRight[0] - p.shoulderLeft[0] >= 0.02 &&
        maxShoulderY - minShoulderY <= 0.1 &&
        p.neck[1] <= minShoulderY &&
        maxShoulderY < p.bust[1] &&
        p.bust[1] < p.waist[1] &&
        p.waist[1] < p.hip[1] &&
        p.hip[1] < p.hem[1]
      );
    },
    {
      path: ["anchorPoints"],
      message: "Invalid shoulder placement or vertical anchor order",
    },
  );
export const fittingRoutes = Router();
fittingRoutes.get("/:id/fitting", async (req, res) => {
  const dress = await db.dress.findUnique({
    where: { id: id.parse(req.params.id), ...publicDress },
    select: {
      silhouette: true,
      id: true,
      measurements: { orderBy: { id: "asc" } },
      anchor: { include: { image: { select: imageFields } } },
    },
  });
  if (!dress) missing("Dress");
  const anchor = dress.anchor;
  if (
    !anchor ||
    anchor.image.imageType !== "fitting" ||
    !anchor.image.isPrimary ||
    !dress.measurements.length
  )
    throw notReady();
  ok(res, "Fitting data retrieved", {
    silhouette: dress.silhouette,
    dressId: dress.id,
    fittingReady: true,
    image: anchor.image,
    measurements: dress.measurements,
    coordinateSystem: "normalized",
    schemaVersion: anchor.schemaVersion,
    anchorPoints: anchor.anchorPoints,
    alignment: {
      origin: "top-left",
      method: "anchor-based-2d-overlay",
      scaleX: ["shoulderLeft", "shoulderRight"],
      scaleY: ["neck", "hip"],
      translate: "neck",
      pixelConversion: "multiply normalized x/y by original image width/height",
    },
  });
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: uploadLimit,
    files: 1,
    fields: 4,
    fieldSize: 256,
    parts: 6,
  },
});
const sortOrder = z.number().int().min(0).max(1000);
const imageMetadata = z.strictObject({
  isPrimary: z.boolean().optional(),
  sortOrder: sortOrder.optional(),
});
const multipartFields = z.strictObject({
  imageType: z.enum(["catalog", "fitting"]),
  isPrimary: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  sortOrder: z
    .string()
    .regex(/^\d{1,4}$/)
    .transform(Number)
    .pipe(sortOrder)
    .optional(),
  replaceImageId: id.optional(),
});
export const dressFittingAdminRoutes = Router();
dressFittingAdminRoutes.param("id", (_req, res, next, value) => {
  res.locals.dressId = id.parse(value);
  next();
});
dressFittingAdminRoutes.get("/:id/measurements", async (_req, res) => {
  const dress = await db.dress.findUnique({
    where: { id: res.locals.dressId },
    select: { measurements: { orderBy: { id: "asc" } } },
  });
  if (!dress) missing("Dress");
  ok(res, "Measurements retrieved", dress.measurements);
});
dressFittingAdminRoutes.post("/:id/measurements", async (req, res) => {
  const data = validateMeasurement(measurementFields.parse(req.body));
  const dressId = res.locals.dressId;
  const measurement = await adminDressTransaction(dressId, (tx) =>
    tx.dressMeasurement.create({ data: { dressId, ...data } }),
  );
  ok(res, "Measurement created", measurement, 201);
});
dressFittingAdminRoutes.patch(
  "/:id/measurements/:measurementId",
  async (req, res) => {
    const patch = measurementFields
      .partial()
      .refine((value) => Object.keys(value).length > 0)
      .parse(req.body);
    const where = {
      dressId: Number(res.locals.dressId),
      id: id.parse(req.params.measurementId),
    };
    const measurement = await adminDressTransaction(
      where.dressId,
      async (tx) => {
        const previous = await tx.dressMeasurement.findUniqueOrThrow({
          where,
          select: {
            sizeLabel: true,
            bustCm: true,
            waistCm: true,
            hipCm: true,
            lengthCm: true,
            shoulderCm: true,
            sleeveCm: true,
            bodyFit: true,
          },
        });
        return tx.dressMeasurement.update({
          where,
          data: validateMeasurement(
            measurementFields.parse({ ...previous, ...patch }),
          ),
        });
      },
    );
    ok(res, "Measurement updated", measurement);
  },
);
dressFittingAdminRoutes.delete(
  "/:id/measurements/:measurementId",
  async (req, res) => {
    const where = {
      dressId: Number(res.locals.dressId),
      id: id.parse(req.params.measurementId),
    };
    await adminDressTransaction(where.dressId, (tx) =>
      tx.dressMeasurement.delete({ where }),
    );
    res.sendStatus(204);
  },
);
dressFittingAdminRoutes.get("/:id/images", async (_req, res) => {
  const dress = await db.dress.findUnique({
    where: { id: res.locals.dressId },
    select: {
      images: {
        select: imageFields,
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!dress) missing("Dress");
  ok(res, "Images retrieved", dress.images);
});
dressFittingAdminRoutes.post(
  "/:id/images",
  limit(12),
  upload.single("file"),
  async (req, res) => {
    const fields = multipartFields.parse(req.body);
    if (!req.file)
      throw new HttpError(400, "FILE_REQUIRED", "Image file is required");
    const dressId = res.locals.dressId;
    if (
      !(await db.dress.findUnique({
        where: { id: dressId },
        select: { id: true },
      }))
    )
      missing("Dress");
    const asset = await uploadImage(
      req.file.buffer,
      fields.imageType === "fitting",
    );
    const saved = await adminDressTransaction(dressId, async (tx) => {
      const previous =
        fields.replaceImageId === undefined
          ? null
          : await tx.dressImage.findUniqueOrThrow({
              where: {
                id: fields.replaceImageId,
                dressId,
                imageType: fields.imageType,
              },
            });
      const isPrimary =
        fields.isPrimary ??
        (fields.imageType === "fitting" || Boolean(previous?.isPrimary));
      if (isPrimary) await demoteImage(tx, dressId, fields.imageType);
      if (previous) await tx.dressImage.delete({ where: { id: previous.id } });
      const image = await tx.dressImage.create({
        data: {
          ...asset,
          dressId,
          imageType: fields.imageType,
          isPrimary,
          sortOrder: fields.sortOrder ?? previous?.sortOrder,
        },
        select: imageFields,
      });
      return { image, previous };
    }).catch(async (error) => {
      // With an ambiguous commit outcome, preserve the uploaded file until its reference can be checked.
      try {
        if (
          !(await db.dressImage.findUnique({
            where: { storagePublicId: asset.storagePublicId },
            select: { id: true },
          }))
        ) {
          await cleanupImage(asset.storagePublicId);
        }
      } catch {
        logError(
          "cloudinary_reference_check_failed:" + asset.storagePublicId,
          error,
        );
      }
      throw error;
    });
    const storageCleanupPending = saved.previous
      ? !(await cleanupImage(saved.previous.storagePublicId))
      : false;
    ok(res, "Image uploaded", { ...saved.image, storageCleanupPending }, 201);
  },
);
async function demoteImage(tx, dressId, imageType, except) {
  if (imageType === "fitting")
    await tx.dressAnchor.deleteMany({
      where: { dressId, ...(except && { dressImageId: { not: except } }) },
    });
  await tx.dressImage.updateMany({
    where: {
      dressId,
      imageType,
      isPrimary: true,
      ...(except && { id: { not: except } }),
    },
    data: { isPrimary: false },
  });
}
dressFittingAdminRoutes.patch("/:id/images/:imageId", async (req, res) => {
  const input = imageMetadata
    .refine((value) => Object.keys(value).length > 0)
    .parse(req.body);
  const where = {
    dressId: Number(res.locals.dressId),
    id: id.parse(req.params.imageId),
  };
  const image = await adminDressTransaction(where.dressId, async (tx) => {
    const previous = await tx.dressImage.findUniqueOrThrow({ where });
    if (input.isPrimary)
      await demoteImage(tx, where.dressId, previous.imageType, where.id);
    if (input.isPrimary === false)
      await tx.dressAnchor.deleteMany({
        where: { dressId: where.dressId, dressImageId: where.id },
      });
    return tx.dressImage.update({ where, data: input, select: imageFields });
  });
  ok(res, "Image metadata updated", image);
});
dressFittingAdminRoutes.delete("/:id/images/:imageId", async (req, res) => {
  const where = {
    dressId: Number(res.locals.dressId),
    id: id.parse(req.params.imageId),
  };
  const asset = await adminDressTransaction(where.dressId, (tx) =>
    tx.dressImage.delete({ where }),
  );
  const storageCleanupPending = !(await cleanupImage(asset.storagePublicId));
  ok(res, "Image removed from dress", { storageCleanupPending });
});
dressFittingAdminRoutes.get("/:id/anchors", async (_req, res) => {
  const dress = await db.dress.findUnique({
    where: { id: res.locals.dressId },
    select: { anchor: true },
  });
  if (!dress) missing("Dress");
  if (!dress.anchor) missing("Dress anchors");
  ok(res, "Anchors retrieved", {
    ...dress.anchor,
    coordinateSystem: "normalized",
  });
});
dressFittingAdminRoutes.put("/:id/anchors", async (req, res) => {
  const { coordinateSystem, ...input } = anchorInput.parse(req.body);
  const dressId = res.locals.dressId;
  const anchor = await adminDressTransaction(dressId, async (tx) => {
    const image = await tx.dressImage.findUnique({
      where: {
        id: input.dressImageId,
        dressId,
        imageType: "fitting",
        isPrimary: true,
      },
    });
    if (
      !image ||
      image.width < 64 ||
      image.height < 64 ||
      image.width > 4096 ||
      image.height > 4096
    ) {
      throw new HttpError(
        422,
        "INVALID_FITTING_IMAGE",
        "Anchor metadata must refer to the primary fitting image",
      );
    }
    return tx.dressAnchor.upsert({
      where: { dressId },
      create: { ...input, dressId },
      update: input,
    });
  });
  ok(res, "Anchors saved", { ...anchor, coordinateSystem });
});
const eventKey = z.string().regex(/^[a-z0-9_-]{8,64}$/);
const eventInput = z
  .strictObject({
    dressId: z.number().int().positive().max(2147483647),
    eventType: z.enum([
      "product_view",
      "product_selected",
      "fitting_started",
      "fitting_completed",
    ]),
    eventKey,
    startedEventKey: eventKey.optional(),
    metadata: z
      .strictObject({
        source: z.enum(["catalog", "wardrobe", "recommendation"]).optional(),
        action: z.enum(["impression", "detail"]).optional(),
        recommendationBatchId: z.uuid().optional(),
      })
      .optional(),
  })
  .refine(
    (value) =>
      (value.eventType === "fitting_completed") ===
      Boolean(value.startedEventKey),
    {
      path: ["startedEventKey"],
      message: "Required only for fitting_completed",
    },
  );
export const eventRoutes = Router();
eventRoutes.post("/", limit(120), async (req, res) => {
  const { startedEventKey, ...data } = eventInput.parse(req.body);
  const sessionId = (await requireAnonymous(req)).id;
  if (
    data.metadata?.recommendationBatchId &&
    !(await db.recommendationLog.findFirst({
      where: {
        sessionId,
        dressId: data.dressId,
        recommendationBatchId: data.metadata.recommendationBatchId,
      },
    }))
  )
    throw new HttpError(422, "INVALID_BATCH", "Invalid recommendation source");
  const key = { sessionId, eventKey: data.eventKey };
  const where = { sessionId_eventKey: key };
  const result = await adminDressTransaction(data.dressId, async (tx) => {
    const previous = await tx.fittingEvent.findUnique({ where });
    if (previous) return { event: previous, created: false };
    const dress = await tx.dress.findUnique({
      where: { id: data.dressId, ...publicDress },
      select: {
        anchor: {
          select: { image: { select: { isPrimary: true, imageType: true } } },
        },
        _count: { select: { measurements: true } },
      },
    });
    if (!dress) missing("Dress");
    if (
      data.eventType === "fitting_started" &&
      (!dress.anchor?.image.isPrimary ||
        dress.anchor.image.imageType !== "fitting" ||
        !dress._count.measurements)
    )
      throw notReady();
    if (
      startedEventKey &&
      !(await tx.fittingEvent.findUnique({
        where: {
          sessionId_eventKey: { sessionId, eventKey: startedEventKey },
          dressId: data.dressId,
          eventType: "fitting_started",
        },
      }))
    )
      throw new HttpError(
        422,
        "INVALID_FITTING_START",
        "A matching fitting_started event is required",
      );
    return {
      event: await tx.fittingEvent.create({ data: { ...data, sessionId } }),
      created: true,
    };
  }).catch(async (error) => {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const event = await db.fittingEvent.findUniqueOrThrow({ where });
      return { event, created: false };
    }
    throw error;
  });
  if (
    result.event.dressId !== data.dressId ||
    result.event.eventType !== data.eventType
  ) {
    throw new HttpError(
      409,
      "EVENT_KEY_CONFLICT",
      "Event key is already used for another event",
    );
  }
  ok(
    res,
    result.created ? "Event recorded" : "Event already recorded",
    result.event,
    result.created ? 201 : 200,
  );
});
