import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { db } from "../config";
import { HttpError, id, missing, ok, pagination } from "../http";

export const publicDress = {
  status: "active",
  category: { status: "active" },
} satisfies Prisma.DressWhereInput;
export const readyDress = {
  measurements: { some: {} },
  anchor: { is: { image: { imageType: "fitting", isPrimary: true } } },
} satisfies Prisma.DressWhereInput;
export const imageFields = {
  id: true,
  imageType: true,
  imageUrl: true,
  width: true,
  height: true,
  isPrimary: true,
  sortOrder: true,
} as const;
export const catalogImages = {
  where: { imageType: "catalog" },
  select: imageFields,
  orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { id: "asc" }],
} satisfies Prisma.Dress$imagesArgs;
const catalogInclude = {
  category: true,
  images: { ...catalogImages, take: 1 },
  _count: { select: { measurements: true } },
  anchor: {
    select: { image: { select: { imageType: true, isPrimary: true } } },
  },
} satisfies Prisma.DressInclude;
const detailInclude = {
  ...catalogInclude,
  images: catalogImages,
  measurements: { orderBy: { id: "asc" } },
} satisfies Prisma.DressInclude;

function presentDress<
  T extends {
    _count: { measurements: number };
    anchor: { image: { imageType: string; isPrimary: boolean } } | null;
  },
>(dress: T) {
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
  categoryId: z.number().int().positive().max(2147483647),
  status: dressStatus.optional(),
});
const nonempty = (value: object) => Object.keys(value).length > 0;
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

export function adminDressTransaction<T>(
  dressId: number,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      { id: number }[]
    >`SELECT id FROM dresses WHERE id = ${dressId} FOR UPDATE`;
    if (!rows.length) missing("Dress");
    return operation(tx);
  });
}
export async function findDress(id: number, admin = false) {
  const dress = await db.dress.findUnique({
    where: { id, ...(!admin && publicDress) },
    include: detailInclude,
  });
  if (!dress) missing("Dress");
  return presentDress(dress);
}
function dressCatalog(admin: boolean) {
  const routes = Router();
  routes.get("/", async (req, res) => {
    const query = (
      admin ? listQuery.extend({ status: dressStatus.optional() }) : listQuery
    )
      .strict()
      .parse(req.query);
    const { page, limit, search, categoryId, sortBy, sortOrder, fittingReady } =
      query;
    const where: Prisma.DressWhereInput = {
      ...(admin
        ? "status" in query && {
            status: query.status as z.infer<typeof dressStatus>,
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

function categoryCatalog(admin: boolean) {
  const routes = Router();
  routes.get("/", async (req, res) => {
    const query = (
      admin ? pagination.extend({ status: status.optional() }) : pagination
    )
      .strict()
      .parse(req.query);
    const { page, limit } = query;
    const where: Prisma.CategoryWhereInput = {
      status: admin
        ? "status" in query
          ? (query.status as z.infer<typeof status>)
          : undefined
        : "active",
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
