<script lang="ts">
  import { resolve } from "$app/paths";

  import { onMount, onDestroy } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import { dev } from "$app/env";
  import { fade } from "svelte/transition";
  import {
    ArrowLeft,
    ArrowRight,
    ChevronDown,
    Download,
    Minus,
    Plus,
    RotateCcw,
    Ruler,
    ScanLine,
    Shirt,
    X,
  } from "@lucide/svelte";
  import Feedback from "#lib/Feedback.svelte";
  import AvatarStage from "#lib/AvatarStage.svelte";
  import {
    brand,
    message,
    publicImage,
    query,
    request,
    ApiError,
  } from "#lib/http.ts";
  import { bodySchema } from "#lib/schemas.ts";
  import { session, track } from "#lib/activity.ts";
  import { align } from "#lib/geometry.ts";
  import { downloadStage } from "#lib/export.ts";
  import type {
    Avatar,
    Body,
    Dress,
    Fitting,
    PageMeta,
    Recommendation,
  } from "#lib/types.ts";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const fields = [
    { key: "heightCm", label: "Tinggi badan", unit: "cm", optional: false },
    { key: "weightKg", label: "Berat badan", unit: "kg", optional: false },
    { key: "bustCm", label: "Lingkar dada", unit: "cm", optional: true },
    { key: "waistCm", label: "Lingkar pinggang", unit: "cm", optional: true },
    { key: "hipCm", label: "Lingkar pinggul", unit: "cm", optional: true },
  ] as const;
  type Field = (typeof fields)[number]["key"];
  let values = $state<Partial<Record<Field, number>>>({});
  let errors = $state<Partial<Record<Field, string>>>({});
  let avatar = $state<Avatar | null>(null);
  let currentBody: Body | undefined;
  let selected = $state<Pick<Dress, "id" | "name" | "fittingReady"> | null>(
    null,
  );
  let fitted = $state<Fitting | null>(null);
  let recommendations = $state<Recommendation[]>([]);
  let batchId = $state<string | undefined>();
  let chosenBatch = $state<string | undefined>();
  let popularity = $state(false);
  let recBusy = $state(false),
    recError = $state(""),
    avatarBusy = $state(false),
    avatarError = $state("");
  let fitBusy = $state(false),
    fitError = $state(""),
    ready = $state(false),
    sessionError = $state("");
  let hydrated = $state(false);
  let measurementOpen = $state(true),
    wardrobeOpen = $state(true),
    debug = $state(false),
    zoom = $state(1);
  let wardrobeItems = $state<Dress[]>([]),
    wardrobePage = $state(1),
    wardrobePages = $state(1),
    wardrobeBusy = $state(false),
    wardrobeError = $state("");
  let assetKey = $state("");
  let viewedKey = "";
  let imageRendered = false;
  let activity: Promise<string | null> | undefined;
  let fitRequest: AbortController | undefined,
    bodyRequest: AbortController | undefined,
    wardrobeRequest: AbortController | undefined;
  let preview: HTMLElement;
  let help: HTMLDialogElement;
  let exportBusy = $state(false),
    exportError = $state("");
  const assets = new SvelteMap<number, { data: Fitting; time: number }>();

  let outsideSize = $derived(
    avatar &&
      fitted &&
      fitted.measurements.every((size) =>
        (["bust", "waist", "hip"] as const).some((key) => {
          if (avatar!.measurementSources[key + "Cm"] !== "actual") return false;
          const value = avatar!.effectiveMeasurements[`${key}Cm`],
            range = size.bodyFit[key],
            garment = size[`${key}Cm`];
          return (
            (garment != null && value > garment) ||
            (range != null &&
              Math.max(range.minCm - value, value - range.maxCm, 0) >
                range.toleranceCm)
          );
        }),
      ),
  );
  let measurementsChanged = $derived(
    avatar !== null &&
      fields.some((field) => values[field.key] !== avatar?.input[field.key]),
  );
  let recommendationCategories = $state<Record<number, string>>({});
  onMount(() => {
    hydrated = true;
    wardrobeItems = data.collection;
    wardrobePages = data.collectionMeta?.totalPages ?? 1;
    wardrobeError = data.collectionError;
    void session().catch(
      () =>
        (sessionError =
          "Sesi anonim belum tersambung. Anda tetap dapat membuka studio."),
    );
    if (data.initial) choose(data.initial);
    else if (data.initialError) fitError = data.initialError;
  });
  onDestroy(() => {
    fitRequest?.abort();
    bodyRequest?.abort();
    wardrobeRequest?.abort();
  });

  function clearFit() {
    fitRequest?.abort();
    fitted = null;
    assetKey = "";
    ready = false;
    fitBusy = false;
    imageRendered = false;
    fitError = "";
    exportError = "";
  }
  function selectDress(dress: Pick<Dress, "id" | "name" | "fittingReady">) {
    if (selected?.id === dress.id && (ready || fitBusy || !avatar)) return;
    choose(dress);
  }
  function choose(dress: Pick<Dress, "id" | "name" | "fittingReady">) {
    clearFit();
    selected = dress;
    if (viewedKey !== String(dress.id)) {
      viewedKey = String(dress.id);
      void track(dress.id, "product_selected", undefined, undefined, {
        source: chosenBatch ? "recommendation" : "wardrobe",
        recommendationBatchId: chosenBatch,
      }).catch(() => {});
    }
    if (avatar) void applyDress(dress);
  }
  async function applyDress(
    dress: Pick<Dress, "id" | "name" | "fittingReady">,
  ) {
    clearFit();
    if (!avatar) return;
    if (dress.fittingReady === false) {
      fitError = "Gaun ini belum memiliki aset fitting yang siap.";
      return;
    }
    const controller = new AbortController();
    fitRequest = controller;
    fitBusy = true;
    try {
      const stored = assets.get(dress.id);
      const asset =
        stored && Date.now() - stored.time < 60_000
          ? stored.data
          : (
              await request<Fitting>("/dresses/" + dress.id + "/fitting", {
                signal: controller.signal,
              })
            ).data;
      if (controller.signal.aborted || !avatar) return;
      if (
        !asset.fittingReady ||
        asset.coordinateSystem !== "normalized" ||
        asset.schemaVersion !== 1
      )
        throw new Error("Metadata fitting tidak dapat digunakan.");
      align(avatar, asset.anchorPoints, asset.image.width, asset.image.height);
      assets.set(dress.id, { data: asset, time: Date.now() });
      assetKey = crypto.randomUUID();
      activity = track(dress.id, "fitting_started", assetKey, undefined, {
        source: chosenBatch ? "recommendation" : "wardrobe",
        recommendationBatchId: chosenBatch,
      }).catch(() => null);
      fitted = asset;
    } catch (error) {
      if (controller.signal.aborted) return;
      fitBusy = false;
      fitError =
        error instanceof ApiError
          ? message(error)
          : "Aset atau anchor gaun belum dapat ditampilkan.";
    }
  }
  async function displayed(key: string) {
    if (assetKey !== key || !fitted || imageRendered) return;
    imageRendered = true;
    ready = true;
    fitBusy = false;
    const dressId = fitted.dressId;
    const start = await activity;
    if (start && assetKey === key)
      void track(dressId, "fitting_completed", crypto.randomUUID(), start, {
        source: chosenBatch ? "recommendation" : "wardrobe",
        recommendationBatchId: chosenBatch,
      }).catch(() => {});
  }
  function failedAsset(key: string) {
    if (assetKey !== key) return;
    if (selected) assets.delete(selected.id);
    clearFit();
    fitError = "Gambar fitting gagal dimuat. Coba lagi.";
  }
  async function createAvatar(event: SubmitEvent) {
    event.preventDefault();
    errors = {};
    const valid = bodySchema.safeParse(values);
    if (!valid.success) {
      for (const problem of valid.error.issues) {
        const key = problem.path[0] as Field;
        errors[key] ??= problem.message;
      }
      return;
    }
    bodyRequest?.abort();
    const controller = new AbortController();
    bodyRequest = controller;
    avatarBusy = true;
    avatarError = "";
    recommendations = [];
    recError = "";
    recBusy = false;
    try {
      const response = await request<Avatar>("/avatar/preview", {
        method: "POST",
        body: valid.data,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      clearFit();
      avatar = response.data;
      currentBody = valid.data;
      if (selected) void applyDress(selected);
      if (window.matchMedia("(max-width: 850px)").matches)
        measurementOpen = false;
      void recommend(valid.data, controller);
    } catch (error) {
      if (!controller.signal.aborted) {
        avatarError = message(error);
        if (error instanceof ApiError)
          for (const detail of error.details)
            errors[detail.field as Field] = detail.message;
      }
    } finally {
      if (!controller.signal.aborted) avatarBusy = false;
    }
  }
  async function recommend(body: Body, controller: AbortController) {
    recBusy = true;
    recError = "";
    try {
      await session();
      sessionError = "";
      const result = await request<
        Recommendation[],
        { popularityAvailable: boolean; recommendationBatchId?: string }
      >("/recommendations", {
        method: "POST",
        body,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        batchId = result.meta.recommendationBatchId;
        recommendations = result.data;
        popularity = result.meta.popularityAvailable;
        const names: Record<number, string> = {};
        await Promise.all(
          result.data.map(async (item) => {
            const known = [...wardrobeItems, ...data.collection].find(
              (dress) => dress.id === item.id,
            )?.category;
            const category =
              known ??
              (
                await request<Dress>("/dresses/" + item.id, {
                  signal: controller.signal,
                }).catch(() => null)
              )?.data.category;
            if (category) names[item.id] = category.name;
          }),
        );
        if (!controller.signal.aborted) recommendationCategories = names;
      }
    } catch (error) {
      if (!controller.signal.aborted) recError = message(error);
    } finally {
      if (!controller.signal.aborted) recBusy = false;
    }
  }
  function reset() {
    bodyRequest?.abort();
    clearFit();
    values = {};
    errors = {};
    avatar = null;
    currentBody = undefined;
    recommendations = [];
    selected = null;
    chosenBatch = undefined;
    batchId = undefined;
    avatarError = "";
    recError = "";
    avatarBusy = false;
    recBusy = false;
    zoom = 1;
    measurementOpen = true;
  }
  async function listPage(page: number) {
    wardrobeRequest?.abort();
    const controller = new AbortController();
    wardrobeRequest = controller;
    wardrobeBusy = true;
    wardrobeError = "";
    try {
      const response = await request<Dress[], PageMeta>(
        "/dresses" + query({ limit: 12, page, fittingReady: "true" }),
        { signal: controller.signal },
      );
      if (!controller.signal.aborted) {
        wardrobeItems = response.data;
        wardrobePage = response.meta.page;
        wardrobePages = response.meta.totalPages;
      }
    } catch (error) {
      if (!controller.signal.aborted) wardrobeError = message(error);
    } finally {
      if (!controller.signal.aborted) wardrobeBusy = false;
    }
  }
  async function exportFitting() {
    const svg = preview.querySelector<SVGSVGElement>("[data-avatar-stage]");
    if (!svg) return;
    exportBusy = true;
    exportError = "";
    try {
      await downloadStage(svg);
    } catch {
      exportError = "PNG gagal diunduh. Periksa akses ke gambar gaun.";
    } finally {
      exportBusy = false;
    }
  }
</script>

<svelte:head
  ><title>Studio Fitting — {brand.name}</title><meta
    name="description"
    content="Bentuk avatar 2D dari ukuran tubuh dan coba gaun dari koleksi."
  /></svelte:head
>
<section class="wrap content studio stack">
  <header class="spread studio-header">
    <div>
      <p class="eyebrow">Virtual Fitting</p>
      <h1 class="page-title">Studio Fitting</h1>
    </div>
    <a class="text-link" href={resolve("/(site)/catalog")}
      >Lihat koleksi <ArrowRight size={17} /></a
    >
  </header>
  {#if sessionError}<p class="notice">{sessionError}</p>{/if}
  <div class="studio-grid" class:collapsed={!measurementOpen}>
    <aside class="measurement">
      <button
        class="panel-title"
        disabled={!hydrated}
        aria-expanded={measurementOpen}
        aria-controls="measurement"
        onclick={() => (measurementOpen = !measurementOpen)}
        ><span><Ruler size={20} /> Ukuran tubuh</span><ChevronDown
          size={18}
          class={measurementOpen ? "opened" : ""}
        /></button
      >
      {#if measurementOpen}
        <div id="measurement" class="panel-body stack">
          <p class="small muted">
            Masukkan ukuran Anda untuk membentuk avatar.
          </p>
          <form class="stack" onsubmit={createAvatar} novalidate>
            {#each fields.filter((field) => !field.optional) as field (field.key)}
              <label class="field" for={field.key}
                ><span
                  >{field.label}
                  {#if field.optional}<small class="muted">· Opsional</small
                    >{/if}</span
                >
                <div class="unit">
                  <input
                    id={field.key}
                    type="number"
                    inputmode="decimal"
                    step="any"
                    placeholder="—"
                    bind:value={values[field.key]}
                    required={!field.optional}
                    aria-invalid={!!errors[field.key]}
                    aria-describedby={errors[field.key]
                      ? field.key + "-error"
                      : undefined}
                  /><span>{field.unit}</span>
                </div></label
              >
              {#if errors[field.key]}<small
                  class="field-error"
                  id={field.key + "-error"}>{errors[field.key]}</small
                >{/if}
            {/each}
            <details>
              <summary>Ukuran tambahan (opsional)</summary>
              <p class="small muted">
                Masukkan ukuran tambahan jika Anda mengetahuinya untuk
                meningkatkan kesesuaian visual avatar dan rekomendasi gaun.
              </p>
              {#each fields.filter((field) => field.optional) as field (field.key)}
                <label class="field" for={field.key}
                  ><span
                    >{field.label}
                    {#if field.optional}<small class="muted">· Opsional</small
                      >{/if}</span
                  >
                  <div class="unit">
                    <input
                      id={field.key}
                      type="number"
                      inputmode="decimal"
                      step="any"
                      placeholder="—"
                      bind:value={values[field.key]}
                      required={!field.optional}
                      aria-invalid={!!errors[field.key]}
                      aria-describedby={errors[field.key]
                        ? field.key + "-error"
                        : undefined}
                    /><span>{field.unit}</span>
                  </div></label
                >
                {#if errors[field.key]}<small
                    class="field-error"
                    id={field.key + "-error"}>{errors[field.key]}</small
                  >{/if}
              {/each}
            </details>
            {#if avatarError}<p class="notice error" role="alert">
                {avatarError}
              </p>{/if}
            <button
              class="button primary"
              disabled={!hydrated || avatarBusy}
              type="submit"
              >{avatarBusy
                ? "Membentuk avatar…"
                : avatar
                  ? "Perbarui avatar"
                  : "Bentuk avatar"}</button
            >
            <button
              type="button"
              class="text-link"
              onclick={() => help.showModal()}>Panduan mengukur</button
            >
          </form>
        </div>
      {/if}
    </aside>
    <div class="stage-shell">
      <div class="stage-title spread">
        <div>
          <h2 class="small-title">Ruang coba</h2>
          {#if selected}<p class="small muted">{selected.name}</p>{/if}
        </div>
        {#if avatar}<button
            class="icon-button"
            aria-label="Reset avatar"
            title="Reset avatar"
            onclick={reset}><RotateCcw size={17} /></button
          >{/if}
      </div>
      <div bind:this={preview} class="stage" aria-busy={avatarBusy || fitBusy}>
        {#if avatar}<AvatarStage
            {avatar}
            fitting={fitted}
            {assetKey}
            {zoom}
            {debug}
            onAsset={displayed}
            onFailure={failedAsset}
          />
        {:else}<div class="stage-empty">
            <ScanLine size={56} strokeWidth={1} />
            <h3 class="small-title">Avatar Anda</h3>
            <p>Isi ukuran tubuh untuk memulai fitting.</p>
            {#if !measurementOpen}<button
                class="button primary"
                onclick={() => (measurementOpen = true)}>Masukkan ukuran</button
              >{/if}
          </div>{/if}
        {#if fitBusy}<span class="stage-progress" role="status"
            >Memuat gaun…</span
          >{/if}
      </div>
      <div class="stage-controls spread">
        {#if avatar}
          <div class="flow zoom">
            <button
              class="icon-button"
              aria-label="Perkecil"
              disabled={zoom <= 0.75}
              onclick={() => (zoom = Math.max(0.75, zoom - 0.15))}
              ><Minus size={16} /></button
            ><button
              class="button"
              aria-label="Reset zoom"
              onclick={() => (zoom = 1)}>{Math.round(zoom * 100)}%</button
            ><button
              class="icon-button"
              aria-label="Perbesar"
              disabled={zoom >= 1.6}
              onclick={() => (zoom = Math.min(1.6, zoom + 0.15))}
              ><Plus size={16} /></button
            >
          </div>
          <div class="flow">
            <button
              class="button"
              onclick={() => (measurementOpen = !measurementOpen)}
              >Ubah ukuran</button
            >{#if selected}<button
                class="button"
                onclick={() => {
                  clearFit();
                  selected = null;
                  viewedKey = "";
                }}>Lepas gaun</button
              >{/if}{#if ready}<button
                class="button"
                onclick={exportFitting}
                disabled={exportBusy}
                ><Download size={16} />
                {exportBusy ? "Menyiapkan…" : "Unduh PNG"}</button
              >{/if}
          </div>
        {:else}<span class="small muted"
            >Avatar parametrik dari ukuran tubuh</span
          >{/if}
      </div>
      {#if ready && selected}{#key assetKey}<Feedback
            dressId={selected.id}
            contextKey={assetKey}
            recommendationBatchId={chosenBatch}
          />{/key}{/if}
      {#if outsideSize}<p class="notice">
          Ukuran aktual Anda melampaui rentang variasi gaun yang tersedia.
          Konfirmasikan ukuran dengan MUA sebelum memilih gaun ini.
        </p>{/if}
      {#if fitError}<div class="notice error" role="alert">
          {fitError}
          {#if selected && avatar && selected.fittingReady !== false}<button
              class="text-link"
              onclick={() => selected && applyDress(selected)}>Coba lagi</button
            >{/if}
        </div>{/if}
      {#if exportError}<p class="notice error" role="alert">
          {exportError}
        </p>{/if}
      {#if ready && fitted && !fitted.anchorPoints.bustLeft}<p
          class="stage-caption small muted"
        >
          Penyelarasan dasar. Aset ini belum memiliki titik kontur regional.
        </p>{/if}
      {#if avatar && Object.keys(avatar.estimatedMeasurements).length}<p
          class="stage-caption small muted"
        >
          Proporsi {Object.keys(avatar.estimatedMeasurements)
            .map((key) =>
              key === "bustCm"
                ? "dada"
                : key === "waistCm"
                  ? "pinggang"
                  : "pinggul",
            )
            .join(" dan ")} menggunakan estimasi visual.
        </p>{/if}
      {#if dev && avatar}<label class="stage-caption small muted"
          ><input type="checkbox" bind:checked={debug} /> Tampilkan anchor</label
        >{/if}
    </div>
    <aside class="wardrobe">
      <button
        class="panel-title"
        disabled={!hydrated}
        aria-controls="wardrobe"
        aria-expanded={wardrobeOpen}
        onclick={() => (wardrobeOpen = !wardrobeOpen)}
        ><span><Shirt size={20} /> Pilih gaun</span><ChevronDown
          size={18}
          class={wardrobeOpen ? "opened" : ""}
        /></button
      >
      {#if wardrobeOpen}<div class="panel-body stack" id="wardrobe">
          {#if wardrobeError}<p class="notice error">
              {wardrobeError}
              <button class="text-link" onclick={() => listPage(wardrobePage)}
                >Coba lagi</button
              >
            </p>
          {:else if wardrobeBusy}<div
              class="skeleton"
              aria-label="Memuat pilihan gaun"
            ></div>
          {:else if wardrobeItems.length}
            <div class="wardrobe-list">
              {#each wardrobeItems as dress (dress.id)}<button
                  class="wardrobe-item"
                  aria-pressed={selected?.id === dress.id}
                  onclick={() => {
                    chosenBatch = undefined;
                    selectDress(dress);
                  }}
                  >{#if dress.images?.[0]}<img
                      src={publicImage(dress.images[0].imageUrl, 150)}
                      alt=""
                      loading="lazy"
                    />{:else}<Shirt size={22} />{/if}<span
                    ><strong>{dress.name}</strong><small class="muted"
                      >{dress.category?.name ?? "Koleksi"}</small
                    ></span
                  ></button
                >{/each}
            </div>
            {#if wardrobePages > 1}<div class="flow">
                <button
                  class="icon-button"
                  aria-label="Gaun sebelumnya"
                  disabled={wardrobePage <= 1}
                  onclick={() => listPage(wardrobePage - 1)}
                  ><ArrowLeft size={15} /></button
                ><span class="small">{wardrobePage}/{wardrobePages}</span
                ><button
                  class="icon-button"
                  aria-label="Gaun berikutnya"
                  disabled={wardrobePage >= wardrobePages}
                  onclick={() => listPage(wardrobePage + 1)}
                  ><ArrowRight size={15} /></button
                >
              </div>{/if}
          {:else}<p class="empty">Belum ada gaun yang siap dicoba.</p>{/if}
        </div>{/if}
    </aside>
  </div>
  {#if avatar}
    <section class="recommendations stack" transition:fade={{ duration: 150 }}>
      <div>
        <p class="eyebrow">Pilihan sesuai ukuran</p>
        <h2 class="section-title">Rekomendasi gaun</h2>
      </div>
      {#if measurementsChanged}<p class="empty">
          Perbarui avatar untuk melihat rekomendasi dari ukuran yang baru.
        </p>
      {:else if recBusy}<div
          class="skeleton"
          aria-label="Memuat rekomendasi"
        ></div>
      {:else if recError}<p class="notice error">
          {recError}
          <button
            class="text-link"
            onclick={() =>
              currentBody && bodyRequest && recommend(currentBody, bodyRequest)}
            >Coba lagi</button
          >
        </p>
      {:else if recommendations.length}
        {#if !popularity}<p class="small muted">
            Peringkat berdasarkan ukuran tubuh. Data popularitas belum tersedia.
          </p>{/if}
        <div class="grid">
          {#each recommendations as item (item.id)}<article
              class="outlined stack"
            >
              {#if item.catalogImage}<div class="media">
                  <img
                    src={publicImage(item.catalogImage.imageUrl, 480)}
                    alt={item.name}
                    loading="lazy"
                  />
                </div>{/if}
              <div>
                <p class="eyebrow">Ukuran {item.measurement.sizeLabel}</p>
                <h3 class="small-title">{item.name}</h3>
                {#if recommendationCategories[item.id]}<p class="small muted">
                    {recommendationCategories[item.id]}
                  </p>{/if}<a
                  class="text-link"
                  href={resolve("/(site)/catalog/[id]", {
                    id: String(item.id),
                  })}>Detail koleksi</a
                >
              </div>
              <p class="small muted">
                {item.reason}
              </p>
              {#if popularity && item.popularityScore > 0}<span
                  class="small muted">Pernah dicoba pengunjung lain</span
                >{/if}
              {#if batchId}<Feedback
                  dressId={item.id}
                  contextKey={batchId}
                  recommendationBatchId={batchId}
                  measurementId={item.measurement.id}
                />{/if}
              <button
                class="button"
                onclick={() => {
                  chosenBatch = batchId;
                  selectDress({ ...item, fittingReady: true });
                }}>Coba gaun</button
              >
            </article>{/each}
        </div>
      {:else}<p class="empty">
          Belum ada gaun yang sesuai dengan ukuran ini.
        </p>{/if}
    </section>
  {/if}
</section>
<dialog bind:this={help} aria-labelledby="guide-title">
  <div class="dialog-inner">
    <div class="spread">
      <h2 id="guide-title" class="small-title">Panduan mengukur</h2>
      <form method="dialog">
        <button class="icon-button" aria-label="Tutup panduan"
          ><X size={18} /></button
        >
      </form>
    </div>
    <p>
      <strong>Tinggi:</strong> ukur dari lantai hingga puncak kepala tanpa sepatu.
    </p>
    <p><strong>Dada:</strong> lingkarkan pita di bagian dada terlebar.</p>
    <p>
      <strong>Pinggang:</strong> ukur di lipatan alami pinggang.
      <strong>Pinggul:</strong> ukur di bagian pinggul terlebar.
    </p>
    <p class="small muted">Jaga pita ukur tetap mendatar dan nyaman.</p>
  </div>
</dialog>

<style>
  .studio {
    padding-top: 2rem;
  }
  .studio-header .page-title {
    font-size: clamp(3.25rem, 6vw, 5.4rem);
  }
  .studio-grid {
    display: grid;
    grid-template-columns: minmax(190px, 0.78fr) minmax(0, 1.85fr) minmax(
        175px,
        0.76fr
      );
    gap: 1rem;
    align-items: start;
  }
  .studio-grid.collapsed {
    grid-template-columns: minmax(145px, 0.53fr) minmax(0, 2fr) minmax(
        175px,
        0.76fr
      );
  }
  aside,
  .stage-shell {
    border: 1px solid var(--line);
    background: var(--paper);
    min-width: 0;
  }
  .panel-title {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.4rem;
    text-align: left;
    font-size: 0.88rem;
    font-weight: 800;
    padding: 0.9rem 0.85rem;
    min-height: 49px;
  }
  .panel-title span {
    display: flex;
    align-items: center;
    gap: 0.52rem;
  }
  .panel-title :global(.opened) {
    transform: rotate(180deg);
  }
  .panel-body {
    padding: 0.8rem 0.85rem 1rem;
    border-top: 1px solid var(--line);
  }
  .panel-body form {
    gap: 0.73rem;
  }
  .unit {
    position: relative;
  }
  .unit input {
    padding-right: 2.5rem;
  }
  .unit span {
    position: absolute;
    right: 0.55rem;
    top: 0.64rem;
    color: var(--muted);
  }
  .stage-title,
  .stage-controls {
    padding: 0.8rem 0.95rem;
  }
  .stage {
    position: relative;
    height: clamp(450px, 59vw, 595px);
    display: grid;
    place-items: center;
    overflow: hidden;
    background: #eee7df;
  }
  .stage :global(svg[data-avatar-stage]) {
    position: absolute;
    inset: 0;
    display: block;
    padding: 1rem;
  }
  .stage-empty {
    text-align: center;
    color: var(--muted);
    display: grid;
    justify-items: center;
    gap: 0.7rem;
    padding: 1rem;
  }
  .stage-empty :global(svg) {
    padding: 0;
    color: var(--wine);
  }
  .stage-progress {
    position: absolute;
    bottom: 1rem;
    background: var(--paper);
    border: 1px solid var(--line);
    padding: 0.4rem 0.75rem;
    font-size: 0.8rem;
  }
  .stage-caption {
    display: block;
    padding: 0.45rem 0.95rem;
  }
  .wardrobe-list {
    display: grid;
    gap: 0.45rem;
  }
  .wardrobe-item {
    display: flex;
    align-items: center;
    text-align: left;
    gap: 0.58rem;
    padding: 0.48rem;
    min-width: 0;
    border: 1px solid var(--line);
    background: var(--cream);
    font-size: 0.78rem;
  }
  .wardrobe-item[aria-pressed="true"] {
    border-color: var(--wine);
    background: #f3e5e6;
  }
  .wardrobe-item img {
    width: 46px;
    height: 57px;
    background: var(--sand);
    object-fit: contain;
  }
  .wardrobe-item small {
    display: block;
  }
  .recommendations {
    margin-top: 1rem;
  }
  @media (max-width: 850px) {
    .studio-grid,
    .studio-grid.collapsed {
      grid-template-columns: 1fr 1fr;
    }
    .stage-shell {
      grid-column: 1/-1;
      grid-row: 1;
    }
    .stage {
      height: min(590px, 95vw);
    }
  }
  @media (max-width: 540px) {
    .studio-grid,
    .studio-grid.collapsed {
      grid-template-columns: 1fr;
    }
    .stage {
      height: 112vw;
      min-height: 335px;
      max-height: 520px;
    }
    .stage-controls .flow {
      gap: 0.35rem;
    }
    .stage-controls .button {
      padding: 0.5rem 0.55rem;
      font-size: 0.76rem;
    }
    .zoom .icon-button {
      width: 37px;
    }
    .studio-header {
      align-items: flex-end;
    }
  }
</style>
