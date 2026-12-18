import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hash } from "argon2";
import { v2 as cloudinary } from "cloudinary";
import sharp from "sharp";
import request from "supertest";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";

const testUrl = process.env.TEST_DATABASE_URL;
if (testUrl && !/^\/[a-zA-Z0-9_]+_test$/.test(new URL(testUrl).pathname)) {
  throw new Error(
    "TEST_DATABASE_URL must target a dedicated database ending in _test",
  );
}
vi.stubEnv(
  "DATABASE_URL",
  testUrl ?? "mysql://unused@127.0.0.1:3306/unused_test",
);
vi.stubEnv("FRONTEND_ORIGIN", "http://localhost:5173");
vi.stubEnv("COOKIE_SECURE", "false");
vi.stubEnv("COOKIE_SAME_SITE", "lax");
vi.stubEnv("NODE_ENV", "test");
const { app } = await import("../src/app.js");
const { db, env } = await import("../src/config.js");
const { avatarInput, avatarPreview } = await import("../src/modules/avatar.js");
const { anchorInput, bodyFitSchema } =
  await import("../src/modules/fitting.js");
const { prepareImage, removeImage } = await import("../src/modules/storage.js");
const { scoreSize, popularityScore, hybridScore } =
  await import("../src/modules/recommendations.js");
const testCloudinary = process.env.TEST_CLOUDINARY === "true";
if (testCloudinary && (!testUrl || !env.CLOUDINARY_CLOUD_NAME)) {
  throw new Error(
    "Cloudinary integration requires TEST_DATABASE_URL and Cloudinary development credentials",
  );
}
const api = request(app);
const csrf = { "X-CSRF-Protection": "1", Origin: "http://localhost:5173" };
const body = { heightCm: 165, weightKg: 58, bustCm: 88 };
const anchors = {
  neck: [0.5, 0.08],
  shoulderLeft: [0.3, 0.15],
  shoulderRight: [0.7, 0.15],
  bust: [0.5, 0.24],
  waist: [0.5, 0.38],
  hip: [0.5, 0.49],
  hem: [0.5, 0.95],
};
const fit = {
  bust: { minCm: 82, maxCm: 90, easeCm: 4, toleranceCm: 3 },
  waist: { minCm: 66, maxCm: 76, easeCm: 4, toleranceCm: 2 },
};
const garment = {
  sizeLabel: "S",
  bustCm: 94,
  waistCm: 80,
  lengthCm: 148,
  bodyFit: fit,
};

it("validates avatar input and produces deterministic bounded SVG parameters", async () => {
  const response = await api
    .post("/avatar/preview")
    .set(csrf)
    .send(body)
    .expect(200);
  expect(response.body.data.measurementSources.waistCm).toBe("estimated");
  expect(response.body.data).toEqual(avatarPreview(avatarInput.parse(body)));
  const edge = avatarPreview(
    avatarInput.parse({
      heightCm: 120,
      weightKg: 250,
      bustCm: 210,
      waistCm: 40,
      hipCm: 230,
    }),
  );
  for (const [x, y] of Object.values(edge.anchorPoints)) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThanOrEqual(300);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y).toBeLessThanOrEqual(700);
  }
  await api
    .post("/avatar/preview")
    .set(csrf)
    .send({ ...body, bustCm: -1 })
    .expect(400);
  await api
    .post("/avatar/preview")
    .set(csrf)
    .send({ ...body, waistCm: 72, hipCm: 94 })
    .expect(200);
});
it("checks CSRF and protects admin", async () => {
  await api.post("/avatar/preview").send(body).expect(403);
  await api
    .post("/avatar/preview")
    .set({ ...csrf, Origin: "https://unknown.example" })
    .send(body)
    .expect(403);
  await api.get("/admin/dresses").expect(401);
  await api.get("/api/v1/dresses").expect(404);
});
it("rejects flipped anchors and wrong coordinate ranges", () => {
  const metadata = {
    coordinateSystem: "normalized",
    schemaVersion: 1,
    dressImageId: 1,
    anchorPoints: anchors,
  };
  expect(anchorInput.safeParse(metadata).success).toBe(true);
  expect(
    anchorInput.safeParse({
      ...metadata,
      anchorPoints: { ...anchors, shoulderLeft: [0.8, 0.15] },
    }).success,
  ).toBe(false);
  expect(
    anchorInput.safeParse({
      ...metadata,
      anchorPoints: { ...anchors, hem: [0.5, 1.05] },
    }).success,
  ).toBe(false);
});
it("validates actual image bytes and transparency", async () => {
  const transparent = await sharp({
    create: { width: 80, height: 80, channels: 4, background: "#fefefe00" },
  })
    .png()
    .toBuffer();
  const opaque = await sharp({
    create: { width: 80, height: 80, channels: 3, background: "#ffffff" },
  })
    .jpeg()
    .toBuffer();
  expect((await prepareImage(transparent, true)).info.width).toBe(80);
  await expect(prepareImage(opaque, true)).rejects.toThrow();
  await expect(prepareImage(Buffer.from("fake.png"), false)).rejects.toThrow();
  expect((await prepareImage(opaque, false)).info.format).toBe("jpeg");
});
it("scores actual dimensions only, rejects undersized garments, and applies hybrid weights", () => {
  const metadata = bodyFitSchema.parse(fit);
  expect(scoreSize({ bustCm: 88 }, metadata, garment)).toMatchObject({
    status: "potentially_compatible",
    compatibilityScore: 1,
    dimensionsUsed: ["bust"],
  });
  expect(
    scoreSize({ bustCm: 91, waistCm: 72 }, metadata, garment)
      .compatibilityScore,
  ).toBeCloseTo((0.5 * (1 - 0.5 / 3) + 0.3) / 0.8);
  expect(scoreSize({ bustCm: 95 }, metadata, garment).status).toBe(
    "incompatible",
  );
  expect(popularityScore(0, 0)).toBe(0);
  expect(popularityScore(2, 4)).toBe(0.5);
  expect(hybridScore(1, 0.5, 0.7, 0.3)).toBeCloseTo(0.85);
});

describe.skipIf(!testUrl)("MySQL integration", () => {
  const suffix = randomUUID().slice(0, 8);
  const username = "integration_" + suffix;
  const password = "local integration password " + suffix;
  const admin = request.agent(app);
  const customer = request.agent(app);
  let adminId: number;
  let categoryId: number;
  let dressId: number;
  let sessionId: number;

  beforeAll(async () => {
    await db.$connect();
    const record = await db.admin.create({
      data: {
        name: "Test admin",
        username,
        passwordHash: await hash(password),
      },
    });
    adminId = record.id;
  });
  afterAll(async () => {
    if (sessionId)
      await db.anonymousSession.deleteMany({ where: { id: sessionId } });
    if (categoryId) {
      await db.dress.deleteMany({ where: { categoryId } });
      await db.category.deleteMany({ where: { id: categoryId } });
    }
    if (adminId) await db.admin.deleteMany({ where: { id: adminId } });
    await db.$disconnect();
  });

  it("authenticates, supersedes old sessions, revokes on logout and rejects inactive admins", async () => {
    await api.get("/health").expect(200);
    await admin
      .post("/admin/auth/login")
      .set(csrf)
      .send({ username, password: "wrong" })
      .expect(401);
    await db.admin.update({
      where: { id: adminId },
      data: { status: "inactive" },
    });
    await admin
      .post("/admin/auth/login")
      .set(csrf)
      .send({ username, password })
      .expect(401);
    await db.admin.update({
      where: { id: adminId },
      data: { status: "active" },
    });
    const login = await admin
      .post("/admin/auth/login")
      .set(csrf)
      .send({ username, password })
      .expect(200);
    expect(login.body.data.passwordHash).toBeUndefined();
    expect(login.headers["set-cookie"][0]).toContain("HttpOnly");
    const oldCookie = login.headers["set-cookie"][0].split(";")[0];
    await admin
      .post("/admin/auth/login")
      .set(csrf)
      .send({ username, password })
      .expect(200);
    await api.get("/admin/auth/me").set("Cookie", oldCookie).expect(401);
    await admin.get("/admin/auth/me").expect(200);
    await admin.post("/admin/auth/logout").set(csrf).expect(200);
    await admin.get("/admin/auth/me").expect(401);
    await admin
      .post("/admin/auth/login")
      .set(csrf)
      .send({ username, password })
      .expect(200);
  });

  it("runs catalog, fitting, recommendations, event idempotency and analytics against MySQL", async () => {
    const category = await admin
      .post("/admin/categories")
      .set(csrf)
      .send({ name: "Bridal " + suffix, slug: "bridal-" + suffix })
      .expect(201);
    categoryId = category.body.data.id;
    const created = await admin
      .post("/admin/dresses")
      .set(csrf)
      .send({ categoryId, name: "Bridal Dress", slug: "dress-" + suffix })
      .expect(201);
    dressId = created.body.data.id;
    const root = "/admin/dresses/" + dressId;
    const detail = "/dresses/" + dressId;
    await api.get(detail).expect(404);
    await admin.patch(root).set(csrf).send({ status: "active" }).expect(200);
    const listed = await api
      .get("/dresses")
      .query({
        categoryId,
        search: "Bridal",
        page: 1,
        limit: 1,
        sortBy: "name",
        fittingReady: false,
      })
      .expect(200);
    expect(listed.body.meta.total).toBe(1);
    expect(listed.body.data[0].fittingReady).toBe(false);
    await api.get(detail + "/fitting").expect(409);
    const size = await admin
      .post(root + "/measurements")
      .set(csrf)
      .send(garment)
      .expect(201);
    await admin
      .patch(root + "/measurements/" + size.body.data.id)
      .set(csrf)
      .send({ bustCm: 80 })
      .expect(422);
    await admin
      .patch(root + "/measurements/" + size.body.data.id)
      .set(csrf)
      .send({ lengthCm: 150 })
      .expect(200);
    await admin
      .post(root + "/measurements")
      .set(csrf)
      .send({
        ...garment,
        sizeLabel: "M",
        bustCm: 103,
        bodyFit: {
          ...fit,
          bust: { minCm: 91, maxCm: 98, easeCm: 4, toleranceCm: 3 },
        },
      })
      .expect(201);
    // Database fixtures exercise fitting reads without external storage credentials.
    const image = await db.dressImage.create({
      data: {
        dressId,
        imageType: "fitting",
        imageUrl: "https://example.invalid/fixture.png",
        storagePublicId: suffix,
        width: 600,
        height: 1000,
        isPrimary: true,
      },
    });
    await admin
      .put(root + "/anchors")
      .set(csrf)
      .send({
        dressImageId: image.id,
        schemaVersion: 1,
        coordinateSystem: "normalized",
        anchorPoints: anchors,
      })
      .expect(200);
    await api.get(detail + "/fitting").expect(200);
    const session = await customer.post("/sessions").set(csrf).expect(201);
    sessionId = session.body.data.id;
    expect(
      (await customer.post("/sessions").set(csrf).expect(200)).body.data.id,
    ).toBe(sessionId);
    await customer.get("/admin/auth/me").expect(401);
    const recommendation = await customer
      .post("/recommendations")
      .set(csrf)
      .send({ bustCm: 88, waistCm: 72, categoryId })
      .expect(200);
    expect(recommendation.body.data[0]).toMatchObject({
      id: dressId,
      rank: 1,
      measurement: { sizeLabel: "S" },
    });
    const excluded = await customer
      .post("/recommendations")
      .set(csrf)
      .send({ bustCm: 120, categoryId })
      .expect(200);
    expect(excluded.body.data).toEqual([]);
    await customer
      .post("/fitting-events")
      .set(csrf)
      .send({ dressId, eventType: "unknown", eventKey: "test-invalid" })
      .expect(400);
    await customer
      .post("/fitting-events")
      .set(csrf)
      .send({
        dressId,
        eventType: "fitting_completed",
        eventKey: "test-invalid",
        startedEventKey: "not-started",
      })
      .expect(422);
    for (const attempt of [1, 2]) {
      const startedEventKey = "test-start-" + attempt;
      await customer
        .post("/fitting-events")
        .set(csrf)
        .send({
          dressId,
          eventType: "fitting_started",
          eventKey: startedEventKey,
        })
        .expect(201);
      const event = {
        dressId,
        eventType: "fitting_completed",
        eventKey: "test-completed-" + attempt,
        startedEventKey,
      };
      const pair = await Promise.all([
        customer.post("/fitting-events").set(csrf).send(event),
        customer.post("/fitting-events").set(csrf).send(event),
      ]);
      expect(pair.map((response) => response.status).sort()).toEqual([
        200, 201,
      ]);
    }
    const popular = await api.get("/dresses/popular").expect(200);
    expect(
      popular.body.data.find(
        (entry: { dressId: number }) => entry.dressId === dressId,
      ).uniqueFittingSessions,
    ).toBe(1);
    const hybrid = await customer
      .post("/recommendations")
      .set(csrf)
      .send({ bustCm: 88, categoryId })
      .expect(200);
    expect(hybrid.body.meta.popularityAvailable).toBe(true);
    expect(hybrid.body.data[0].popularityScore).toBeGreaterThan(0);
    for (const path of [
      "overview",
      "popular-dresses",
      "fitting-trends",
      "recommendations",
    ]) {
      await admin.get("/admin/analytics/" + path).expect(200);
    }
    await admin
      .patch(root + "/images/" + image.id)
      .set(csrf)
      .send({ isPrimary: false })
      .expect(200);
    await admin.get(root + "/anchors").expect(404);
    await api.get(detail + "/fitting").expect(409);
    await admin.delete(root).set(csrf).expect(204);
    await api.get(detail).expect(404);
    await db.anonymousSession.update({
      where: { id: sessionId },
      data: { expiresAt: new Date(0) },
    });
    await customer.get("/sessions/current").expect(401);
  }, 20_000);

  it.skipIf(!testCloudinary)(
    "uploads, replaces and deletes fitting assets in Cloudinary",
    async () => {
      const dress = await db.dress.create({
        data: {
          categoryId,
          name: "Cloudinary integration dress",
          slug: "cloudinary-" + suffix,
          status: "active",
        },
      });
      await db.dressMeasurement.create({
        data: { dressId: dress.id, ...garment },
      });
      const root = "/admin/dresses/" + dress.id;
      const fitting = "/dresses/" + dress.id + "/fitting";
      const fixture = await sharp({
        create: { width: 80, height: 96, channels: 4, background: "#4683b880" },
      })
        .png()
        .toBuffer();
      const upload = () =>
        admin
          .post(root + "/images")
          .set(csrf)
          .field("imageType", "fitting");
      const publicIds = new Set<string>();
      async function checkUpload(imageId: number) {
        const image = await db.dressImage.findUniqueOrThrow({
          where: { id: imageId },
        });
        publicIds.add(image.storagePublicId);
        const download = await fetch(image.imageUrl, {
          signal: AbortSignal.timeout(10_000),
        });
        if (!download.ok) {
          const providerReason = download.headers.get("x-cld-error") ?? "";
          const claimExpires = Date.parse(
            process.env.CLOUDINARY_CLOUD_EXPIRES_AT ?? "",
          );
          if (
            claimExpires > Date.now() &&
            [401, 403].includes(download.status) &&
            providerReason === "ACL deny"
          ) {
            const stored = await cloudinary.api.resource(image.storagePublicId);
            expect(stored).toMatchObject({
              width: 80,
              height: 96,
              format: "png",
              secure_url: image.imageUrl,
            });
            console.warn(
              "Cloudinary CDN restricted this request until the cloud is claimed; authenticated asset metadata verified.",
            );
            return image;
          }
          throw new Error(
            `Cloudinary CDN returned ${download.status} (${providerReason})`,
          );
        }
        const stats = await sharp(
          Buffer.from(await download.arrayBuffer()),
        ).stats();
        expect(stats.isOpaque).toBe(false);
        return image;
      }
      try {
        const uploaded = await upload()
          .attach("file", fixture, "fitting.png")
          .expect(201);
        const first = await checkUpload(uploaded.body.data.id);
        const metadata = {
          dressImageId: first.id,
          schemaVersion: 1,
          coordinateSystem: "normalized",
          anchorPoints: anchors,
        };
        await admin
          .put(root + "/anchors")
          .set(csrf)
          .send(metadata)
          .expect(200);
        await api.get(fitting).expect(200);
        const replaced = await upload()
          .field("replaceImageId", String(first.id))
          .attach("file", fixture, "replacement.png")
          .expect(201);
        const second = await checkUpload(replaced.body.data.id);
        expect(replaced.body.data.storageCleanupPending).toBe(false);
        publicIds.delete(first.storagePublicId);
        await admin.get(root + "/anchors").expect(404);
        await api.get(fitting).expect(409);
        await admin
          .put(root + "/anchors")
          .set(csrf)
          .send({ ...metadata, dressImageId: second.id })
          .expect(200);
        await api.get(fitting).expect(200);
        const deleted = await admin
          .delete(root + "/images/" + second.id)
          .set(csrf)
          .expect(200);
        expect(deleted.body.data.storageCleanupPending).toBe(false);
        publicIds.delete(second.storagePublicId);
        await api.get(fitting).expect(409);
      } finally {
        const linked = await db.dressImage.findMany({
          where: { dressId: dress.id },
          select: { storagePublicId: true },
        });
        for (const image of linked) publicIds.add(image.storagePublicId);
        await Promise.all([...publicIds].map(removeImage));
      }
    },
    90_000,
  );

  it("revokes all sessions on password change", async () => {
    await admin
      .patch("/admin/auth/password")
      .set(csrf)
      .send({
        currentPassword: password,
        newPassword: "replacement integration password " + suffix,
      })
      .expect(200);
    await admin.get("/admin/auth/me").expect(401);
    await admin
      .post("/admin/auth/login")
      .set(csrf)
      .send({ username, password })
      .expect(401);
  });
});
