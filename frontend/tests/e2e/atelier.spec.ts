import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const backend = process.env.E2E_BACKEND_URL ?? "http://localhost:5000";
const username = process.env.E2E_ADMIN_USERNAME;
const password = process.env.E2E_ADMIN_PASSWORD;
const mutationSlug = process.env.E2E_MUTATION_SLUG;
async function login(page: Page) {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel("Username").fill(username ?? "");
  await page.getByLabel("Kata sandi", { exact: true }).fill(password ?? "");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
test("customer follows search, dress detail, fitting, events and recommendation", async ({
  page,
  request,
}, info) => {
  const fixture = await (
    await request.get(backend + "/dresses?fittingReady=true&limit=1")
  ).json();
  const dress = fixture.data[0];
  test.skip(!dress, "Memerlukan satu gaun backend yang siap fitting");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Temukan gaun",
  );
  await page.screenshot({
    path: info.outputPath("beranda-desktop.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: "Lihat Koleksi", exact: true }).click();
  await page.getByLabel("Cari gaun").fill(dress.name);
  await page.getByRole("button", { name: "Cari", exact: true }).click();
  await expect(page).toHaveURL(/search=/);
  await expect(
    page.getByRole("link", { name: "Lihat " + dress.name, exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Lihat " + dress.name, exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(dress.name);
  await page.getByRole("link", { name: "Coba Gaun Ini" }).click();
  await page.getByRole("button", { name: "Bentuk avatar" }).click();
  await expect(page.locator("#heightCm-error")).toBeVisible();
  const size = await (
    await request.get(backend + "/dresses/" + dress.id + "/fitting")
  ).json();
  const { bust, waist, hip } = size.data.measurements[0].bodyFit;
  await page.getByLabel("Tinggi badan").fill("166");
  await page.getByLabel("Berat badan").fill("59");
  await page
    .getByLabel("Lingkar dada")
    .fill(String((bust.minCm + bust.maxCm) / 2));
  if (waist)
    await page
      .getByLabel("Lingkar pinggang")
      .fill(String((waist.minCm + waist.maxCm) / 2));
  if (hip)
    await page
      .getByLabel("Lingkar pinggul")
      .fill(String((hip.minCm + hip.maxCm) / 2));
  const complete = page.waitForResponse(
    (response) =>
      response.url().endsWith("/fitting-events") &&
      response.request().postDataJSON()?.eventType === "fitting_completed",
  );
  await page.getByRole("button", { name: "Bentuk avatar" }).click();
  await expect(
    page.getByRole("img", { name: "Avatar 2D mengenakan gaun" }),
  ).toBeVisible();
  expect((await complete).status()).toBe(201);
  expect(
    await page.locator("[data-avatar-stage] image").evaluate((image) => {
      const stage = image.closest("[aria-busy]")?.getBoundingClientRect();
      const box = image.getBoundingClientRect();
      return (
        !!stage &&
        box.right <= stage.right + 1 &&
        box.bottom <= stage.bottom + 1 &&
        box.left >= stage.left - 1 &&
        box.top >= stage.top - 1
      );
    }),
  ).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Rekomendasi gaun" }),
  ).toBeVisible();
  await expect(
    page
      .getByText("Ukuran " + size.data.measurements[0].sizeLabel, {
        exact: true,
      })
      .first(),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("fitting-desktop.png"),
    fullPage: true,
  });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh PNG" }).click();
  expect((await download).suggestedFilename()).toBe("fitting-siluet.png");
  await page.getByRole("button", { name: "Lepas gaun" }).click();
  await expect(
    page.getByRole("img", { name: "Avatar 2D berdasarkan ukuran tubuh" }),
  ).toBeVisible();
  await page.getByRole("button", { name: dress.name }).click();
  await expect(
    page.getByRole("img", { name: "Avatar 2D mengenakan gaun" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: info.outputPath("avatar-mobile.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("mobile navigation and fitting have no page overflow", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Buka navigasi" }).click();
  await page
    .getByRole("navigation", { name: "Navigasi utama" })
    .getByRole("link", { name: "Virtual Fitting" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Studio Fitting" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: info.outputPath("fitting-mobile.png"),
    fullPage: true,
  });
});
test("protected admin, statistics, anchor editor and logout", async ({
  page,
  request,
}, info) => {
  test.skip(
    !username || !password,
    "Atur kredensial admin E2E melalui environment",
  );
  await login(page);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.screenshot({
    path: info.outputPath("dashboard.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: "Statistik", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Distribusi rekomendasi" }),
  ).toBeVisible();
  const items = await (
    await request.get(backend + "/dresses?fittingReady=true&limit=1")
  ).json();
  const dress = items.data[0];
  if (dress) {
    await page.goto("/admin/dresses/" + dress.id);
    await page.getByRole("button", { name: "Anchor", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Pengaturan Anchor" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Perbesar editor" }).click();
    await expect(
      page.getByRole("button", { name: "Reset zoom editor" }),
    ).toHaveText("125%");
    await page.getByRole("button", { name: "Proporsi contoh" }).click();
    await expect(
      page.getByRole("img", { name: "Avatar 2D mengenakan gaun" }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("anchor-editor.png"),
      fullPage: true,
    });
  }
  await page.getByRole("button", { name: "Keluar", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin/dresses");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
test("real admin mutation workflow for an explicitly named temporary draft", async ({
  page,
}) => {
  test.skip(
    !username || !password || !mutationSlug,
    "Memerlukan slug fixture sementara dan kredensial admin",
  );
  await login(page);
  await page.goto("/admin/categories");
  await page.getByRole("button", { name: "Tambah kategori" }).click();
  await page
    .getByLabel("Nama kategori")
    .last()
    .fill("Verifikasi " + mutationSlug);
  await page.getByLabel("Slug").fill(mutationSlug ?? "");
  await page.getByRole("button", { name: "Simpan kategori" }).click();
  await expect(
    page.getByText("Kategori disimpan.", { exact: false }),
  ).toBeVisible();
  await page.goto("/admin/dresses/new");
  await page.getByLabel("Nama gaun").fill("Verifikasi " + mutationSlug);
  await page.getByLabel("Slug").fill(mutationSlug ?? "");
  await page
    .getByRole("combobox", { name: "Kategori", exact: true })
    .selectOption({ label: "Verifikasi " + mutationSlug });
  const sampleImage = path.resolve("../assets/demo/gaun-satin-teluk.png");
  await page.getByLabel("Foto katalog (opsional)").setInputFiles(sampleImage);
  const galleryEndpoint = /\/admin\/dresses\/\d+\/images$/;
  let createCount = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/admin/dresses")
    ) {
      createCount++;
    }
  });
  let imageRejected = false;
  const rejectFirstUpload = async (route: import("@playwright/test").Route) => {
    if (route.request().method() !== "POST" || imageRejected) {
      await route.continue();
      return;
    }
    imageRejected = true;
    await route.fulfill({
      status: 503,
      headers: {
        "Access-Control-Allow-Origin": new URL(page.url()).origin,
        "Access-Control-Allow-Credentials": "true",
      },
      json: { success: false, error: { code: "STORAGE_UNAVAILABLE" } },
    });
  };
  await page.route(galleryEndpoint, rejectFirstUpload);
  await page.getByRole("button", { name: "Buat gaun" }).click();
  await expect(page.getByRole("alert")).toContainText("Gaun sudah disimpan.");
  await page.unroute(galleryEndpoint, rejectFirstUpload);
  let catalogStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const upload = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        galleryEndpoint.test(response.url()),
    );
    await page.getByRole("button", { name: "Lanjutkan unggah" }).click();
    catalogStatus = (await upload).status();
    if (catalogStatus !== 503) break;
  }
  expect(catalogStatus).toBe(201);
  expect(createCount).toBe(1);
  await expect(page).toHaveURL(/\/admin\/dresses\/\d+\?tab=images$/);
  await expect(
    page.getByRole("img", { name: "Foto katalog", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ukuran gaun", exact: true }).click();
  await page.getByRole("button", { name: "Tambah ukuran" }).click();
  await page.getByLabel("Label ukuran").fill("M");
  await page.getByLabel("Dada pakaian (cm)").fill("96");
  await page.getByLabel("Panjang pakaian (cm)").fill("145");
  await page.getByLabel("Dada · Minimum").fill("86");
  await page.getByLabel("Dada · Maksimum").fill("92");
  await page.getByLabel("Dada · Kelonggaran").fill("4");
  await page.getByLabel("Dada · Toleransi").fill("2");
  await page.getByRole("button", { name: "Simpan ukuran" }).click();
  await expect(page.getByText("Variasi ukuran disimpan.")).toBeVisible();
  await page
    .getByRole("button", { name: "Foto dan aset", exact: true })
    .click();
  await page.getByLabel("Jenis gambar").selectOption("fitting");
  await page.locator("input[type=file]").setInputFiles(sampleImage);
  let uploadStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const upload = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        /\/admin\/dresses\/\d+\/images$/.test(response.url()),
    );
    await page.getByRole("button", { name: "Unggah gambar" }).click();
    uploadStatus = (await upload).status();
    if (uploadStatus !== 503) break;
  }
  expect(uploadStatus).toBe(201);
  await expect(
    page.getByText("Aset fitting tersimpan.", { exact: false }),
  ).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Anchor", exact: true }).click();
  const area = page.getByRole("button", { name: /Tempatkan Leher/ });
  const bounds = await area.boundingBox();
  expect(bounds).not.toBeNull();
  await area.click({
    position: { x: bounds!.width * 0.5, y: bounds!.height * 0.045 },
  });
  const marker = page.getByRole("button", { name: "Leher marker" });
  const start = await marker.boundingBox();
  expect(start).not.toBeNull();
  await page.mouse.move(
    start!.x + start!.width / 2,
    start!.y + start!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    start!.x + start!.width / 2 + 20,
    start!.y + start!.height / 2,
    { steps: 5 },
  );
  await page.mouse.up();
  expect(Number(await page.getByLabel(/^X \(/).inputValue())).toBeGreaterThan(
    0.51,
  );
  const points = {
    neck: [0.5, 0.017],
    shoulderLeft: [0.36, 0.023],
    shoulderRight: [0.64, 0.023],
    bust: [0.5, 0.154],
    waist: [0.5, 0.257],
    hip: [0.5, 0.381],
    hem: [0.5, 0.984],
  };
  for (const [label, coordinates] of Object.entries(points)) {
    await page.getByLabel("Jenis anchor").selectOption(label);
    await page.getByLabel(/^X \(/).fill(String(coordinates[0]));
    await page.getByLabel(/^Y \(/).fill(String(coordinates[1]));
    await page.getByLabel(/^Y \(/).blur();
  }
  await page.getByRole("button", { name: "Simpan anchor" }).click();
  await expect(
    page.getByText("Anchor disimpan untuk aset fitting aktif."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Publikasi", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Anchor tersimpan untuk aset utama" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Publikasikan ke katalog" }).click();
  await expect(
    page.getByRole("link", { name: "Buka detail publik" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Kembalikan ke draf" }).click();
  await expect(
    page.getByRole("button", { name: "Publikasikan ke katalog" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Foto dan aset", exact: true })
    .click();
  await page.getByRole("button", { name: /Hapus Aset fitting/ }).click();
  await page.getByRole("button", { name: "Konfirmasi", exact: true }).click();
  await expect(page.getByText("Gambar berhasil dihapus.")).toBeVisible({
    timeout: 30_000,
  });
});
