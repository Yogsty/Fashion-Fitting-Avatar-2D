import { hash } from "argon2";
import { z } from "zod";
import { db, env, logError } from "../src/config.js";
import { newPassword, username } from "../src/modules/auth.js";
async function seed() {
  const input = z
    .object({
      SEED_ADMIN_USERNAME: username,
      SEED_ADMIN_PASSWORD:
        env.NODE_ENV === "development"
          ? z.union([newPassword, z.string().regex(/^\d{6}$/)])
          : newPassword,
      SEED_DEMO_DATA: z.enum(["true", "false"]).default("false"),
    })
    .parse(process.env);
  if (env.NODE_ENV === "production" && input.SEED_DEMO_DATA === "true")
    throw new Error("Demo seed requires a development database");
  const user = input.SEED_ADMIN_USERNAME;
  const passwordHash = await hash(input.SEED_ADMIN_PASSWORD);
  await db.admin.upsert({
    where: { username: user },
    create: { username: user, name: "Admin MUA", passwordHash },
    update: {},
  });
  if (input.SEED_DEMO_DATA === "true") {
    await db.$transaction(async (tx) => {
      const category = await tx.category.upsert({
        where: { slug: "bridal-demo" },
        create: { slug: "bridal-demo", name: "Bridal Demo" },
        update: {},
      });
      const dress = await tx.dress.upsert({
        where: { slug: "gaun-bridal-demo" },
        create: {
          slug: "gaun-bridal-demo",
          name: "Gaun Bridal Demo",
          categoryId: category.id,
          description: "Data demonstrasi ukuran untuk pengembangan.",
        },
        update: {},
      });
      await tx.dressMeasurement.createMany({
        skipDuplicates: true,
        data: [0, 8].map((offset, index) => ({
          dressId: dress.id,
          sizeLabel: ["S", "M"][index],
          bustCm: 94 + offset,
          waistCm: 80 + offset,
          hipCm: 104 + offset,
          lengthCm: 145,
          bodyFit: {
            bust: {
              minCm: 82 + offset,
              maxCm: 90 + offset,
              easeCm: 4,
              toleranceCm: 2,
            },
            waist: {
              minCm: 66 + offset,
              maxCm: 76 + offset,
              easeCm: 4,
              toleranceCm: 2,
            },
            hip: {
              minCm: 92 + offset,
              maxCm: 100 + offset,
              easeCm: 4,
              toleranceCm: 2,
            },
          },
        })),
      });
    });
  }
  console.log("Seed completed");
}
void seed()
  .catch((error) => {
    logError("seed_failed", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
