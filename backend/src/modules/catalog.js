import { Router } from "express";
import { z } from "zod";
import { db } from "../config.js";
import { HttpError, id, missing, ok, pagination } from "../http.js";
export const publicDress = {
  status: "active",
  category: { status: "active" },
};
export const readyDress = {
  measurements: { some: {} },
  anchor: { is: { image: { imageType: "fitting", isPrimary: true } } },
};
export const imageFields = {
  id: true,
  imageType: true,
  imageUrl: true,
  width: true,
  height: true,
  isPrimary: true,
  sortOrder: true,
};
export const catalogImages = {
  where: { imageType: "catalog" },
  select: imageFields,
  orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { id: "asc" }],
};
const catalogInclude = {
  category: true,
  images: { ...catalogImages, take: 1 },
  _count: { select: { measurements: true } },
  anchor: {
    select: { image: { select: { imageType: true, isPrimary: true } } },
  },
};
const detailInclude = {
  ...catalogInclude,
  images: catalogImages,
  measurements: { orderBy: { id: "asc" } },
};
function presentDress(dress) {
  const { _count, anchor, ...fields } = dress;
  return {
    ...fields,
    fittingReady:
      _count.measurements > 0 &&
      anchor?.image.imageType === "fitting" &&
      anchor.image.isPrimary,
  };
}
const status = z.enum(["active", "inactive"]);
const dressStatus = z.enum(["draft", "active", "inactive"]);
const slug = z
  .string()
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const shared = {
  name: z.string().trim().min(1).max(120),
  slug,
  description: z.string().trim().max(5000).nullish(),
};
const categoryInput = z.strictObject({ ...shared, status: status.optional() });
const dressInput = z.strictObject({
  ...shared,
  silhouette: z
    .enum(["bodycon", "mermaid", "a_line", "ball_gown", "empire", "loose"])
    .optional(),
  categoryId: z.number().int().positive().max(2147483647),
  status: dressStatus.optional(),
});
const nonempty = (value) => Object.keys(value).length > 0;
const listQuery = pagination.extend({
  search: z.string().trim().min(1).max(120).optional(),
  categoryId: id.optional(),
  fittingReady: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  sortBy: z.enum(["name", "createdAt", "updatedAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
export function adminDressTransaction(dressId, operation) {
  return db.$transaction(async (tx) => {
    const rows =
      await tx.$queryRaw`SELECT id FROM dresses WHERE id = ${dressId} FOR UPDATE`;
    if (!rows.length) missing("Dress");
    return operation(tx);
  });
}
export async function findDress(id, admin = false) {
  const dress = await db.dress.findUnique({
    where: { id, ...(!admin && publicDress) },
    include: detailInclude,
  });
  if (!dress) missing("Dress");
  return presentDress(dress);
}
function dressCatalog(admin) {
  const routes = Router();
  routes.get("/", async (req, res) => {
    const query = (
      admin ? listQuery.extend({ status: dressStatus.optional() }) : listQuery
    )
      .strict()
      .parse(req.query);
    const { page, limit, search, categoryId, sortBy, sortOrder, fittingReady } =
      query;
    const where = {
      ...(admin
        ? "status" in query && {
            status: query.status,
          }
        : publicDress),
      categoryId,
      ...(search && { name: { contains: search } }),
      ...(fittingReady === true && readyDress),
      ...(fittingReady === false && { NOT: readyDress }),
    };
    const [items, total] = await db.$transaction([
      db.dress.findMany({
        where,
        include: catalogInclude,
        orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.dress.count({ where }),
    ]);
    ok(res, "Dresses retrieved", items.map(presentDress), 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  });
  routes.get("/:id", async (req, res) => {
    ok(res, "Dress retrieved", await findDress(id.parse(req.params.id), admin));
  });
  if (admin) {
    routes.post("/", async (req, res) => {
      const input = dressInput.parse(req.body);
      ok(res, "Dress created", await db.dress.create({ data: input }), 201);
    });
    routes.patch("/:id", async (req, res) => {
      const input = dressInput.partial().refine(nonempty).parse(req.body);
      ok(
        res,
        "Dress updated",
        await db.dress.update({
          where: { id: id.parse(req.params.id) },
          data: input,
        }),
      );
    });
    routes.delete("/:id", async (req, res) => {
      await db.dress.update({
        where: { id: id.parse(req.params.id) },
        data: { status: "inactive" },
      });
      res.sendStatus(204);
    });
  }
  return routes;
}
export const publicDressRoutes = dressCatalog(false);
export const adminDressRoutes = dressCatalog(true);
function categoryCatalog(admin) {
  const routes = Router();
  routes.get("/", async (req, res) => {
    const query = (
      admin ? pagination.extend({ status: status.optional() }) : pagination
    )
      .strict()
      .parse(req.query);
    const { page, limit } = query;
    const where = {
      status: admin ? ("status" in query ? query.status : undefined) : "active",
    };
    const [items, total] = await db.$transaction([
      db.category.findMany({
        where,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.category.count({ where }),
    ]);
    ok(res, "Categories retrieved", items, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  });
  if (admin) {
    routes.get("/:id", async (req, res) => {
      const category = await db.category.findUnique({
        where: { id: id.parse(req.params.id) },
      });
      if (!category) missing("Category");
      ok(res, "Category retrieved", category);
    });
    routes.post("/", async (req, res) => {
      ok(
        res,
        "Category created",
        await db.category.create({ data: categoryInput.parse(req.body) }),
        201,
      );
    });
    routes.patch("/:id", async (req, res) => {
      const data = categoryInput.partial().refine(nonempty).parse(req.body);
      ok(
        res,
        "Category updated",
        await db.category.update({
          where: { id: id.parse(req.params.id) },
          data,
        }),
      );
    });
    routes.delete("/:id", async (req, res) => {
      await db.category.update({
        where: { id: id.parse(req.params.id) },
        data: { status: "inactive" },
      });
      res.sendStatus(204);
    });
  }
  return routes;
}
export const publicCategoryRoutes = categoryCatalog(false);
export const adminCategoryRoutes = categoryCatalog(true);
export const notReady = () =>
  new HttpError(409, "FITTING_NOT_READY", "Dress is not ready for fitting");
