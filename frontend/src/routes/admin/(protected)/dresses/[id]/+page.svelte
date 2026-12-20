<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import type { PageData } from "./$types";
  import { beforeNavigate, goto, refreshAll } from "$app/navigation";
  import {
    ArrowLeft,
    ArrowUpRight,
    Check,
    ChevronRight,
    ImagePlus,
  } from "@lucide/svelte";
  import type { Status } from "#lib/types.ts";
  import { message, request } from "#lib/http.ts";
  import { dressSchema, slugify } from "#lib/schemas.ts";
  import {
    dressImageError,
    uploadDressImage,
    validateDressImage,
  } from "#lib/dress-image-upload.ts";
  import Measurements from "#lib/Measurements.svelte";
  import DressImages from "#lib/DressImages.svelte";
  import AnchorEditor from "#lib/AnchorEditor.svelte";
  let { data }: { data: PageData } = $props();
  const sections = [
    { id: "info", label: "Informasi dasar" },
    { id: "sizes", label: "Ukuran gaun" },
    { id: "images", label: "Foto dan aset" },
    { id: "anchors", label: "Anchor" },
    { id: "publish", label: "Publikasi" },
  ] as const;
  let tab = $state<(typeof sections)[number]["id"]>("info");
  let draft = $state({
    name: "",
    slug: "",
    description: "",
    silhouette: "a_line",
    categoryId: 0,
    status: "draft" as Status,
  });
  let recordId = $state<number | null>(null),
    baseline = $state(""),
    anchorDirty = $state(false),
    busy = $state(false),
    failure = $state(""),
    success = $state("");
  let createdDressId = $state<number | null>(null);
  let catalogFile = $state<File | null>(null);
  let fittingFile = $state<File | null>(null);
  let catalogInput = $state<HTMLInputElement>();
  let fittingInput = $state<HTMLInputElement>();
  let savingLabel = $state("");
  let mainImage = $derived(
    data.images.find(
      (image) => image.imageType === "fitting" && image.isPrimary,
    ),
  );
  let readyAnchor = $derived(
    !!mainImage && data.anchor?.dressImageId === mainImage.id,
  );
  let measuresReady = $derived(data.measurements.length > 0);
  let dirty = $derived(baseline !== "" && JSON.stringify(draft) !== baseline);
  $effect(() => {
    const id = data.dress?.id ?? 0;
    if (recordId === id) return;
    recordId = id;
    tab =
      data.dress && page.url.searchParams.get("tab") === "images"
        ? "images"
        : "info";
    anchorDirty = false;
    createdDressId = null;
    catalogFile = null;
    fittingFile = null;
    failure = "";
    success = "";
    const current = data.dress;
    draft = {
      name: current?.name ?? "",
      slug: current?.slug ?? "",
      description: current?.description ?? "",
      silhouette: current?.silhouette ?? "a_line",
      categoryId: current?.categoryId ?? 0,
      status: current?.status ?? "draft",
    };
    baseline = JSON.stringify(draft);
  });
  beforeNavigate(({ cancel }) => {
    if (
      (dirty || anchorDirty || catalogFile || fittingFile) &&
      !window.confirm("Ada perubahan belum disimpan. Tinggalkan editor?")
    )
      cancel();
  });
  function switchTab(next: typeof tab) {
    if (tab === "anchors" && anchorDirty && next !== "anchors") {
      if (!window.confirm("Anchor belum disimpan. Tinggalkan tab?")) return;
      anchorDirty = false;
    }
    tab = next;
    failure = "";
    success = "";
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    failure = "";
    if (catalogFile || fittingFile) {
      const problem =
        (catalogFile && validateDressImage(catalogFile, "catalog")) ||
        (fittingFile && validateDressImage(fittingFile, "fitting"));
      if (problem) {
        failure = problem;
        return;
      }
    }
    const validated = dressSchema.safeParse({
      ...draft,
      slug: draft.slug || slugify(draft.name),
      description: draft.description || null,
    });
    if (!validated.success) {
      failure = validated.error.issues[0].message;
      return;
    }
    busy = true;
    savingLabel = "Menyimpan gaun…";
    try {
      const newDress = !data.dress;
      let id = data.dress?.id ?? createdDressId;
      if (id === null || dirty || !newDress) {
        const result = await request<{ id: number; slug: string }>(
          "/admin/dresses" + (id === null ? "" : "/" + id),
          {
            method: id === null ? "POST" : "PATCH",
            body: validated.data,
            auth: true,
          },
        );
        id = result.data.id;
        if (newDress) createdDressId = id;
        draft.slug = result.data.slug;
        baseline = JSON.stringify(draft);
      }
      if (newDress) {
        try {
          if (catalogFile) {
            savingLabel = "Mengunggah foto katalog…";
            await uploadDressImage(id, catalogFile, "catalog", {
              primary: true,
            });
            catalogFile = null;
            if (catalogInput) catalogInput.value = "";
          }
          if (fittingFile) {
            savingLabel = "Mengunggah aset fitting…";
            await uploadDressImage(id, fittingFile, "fitting", {
              primary: true,
            });
            fittingFile = null;
            if (fittingInput) fittingInput.value = "";
          }
        } catch (error) {
          failure = "Gaun sudah disimpan. " + dressImageError(error);
          return;
        }
        await goto(
          resolve("/admin/(protected)/dresses/[id]?tab=images", {
            id: String(id),
          }),
          { refreshAll: true },
        );
      } else {
        success = "Informasi dasar disimpan.";
        await refreshAll();
      }
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
  async function publish(status: Status) {
    if (!data.dress || dirty || anchorDirty) return;
    busy = true;
    failure = "";
    success = "";
    try {
      await request("/admin/dresses/" + data.dress.id, {
        method: "PATCH",
        body: { status },
        auth: true,
      });
      draft.status = status;
      baseline = JSON.stringify(draft);
      success =
        status === "active"
          ? "Gaun dipublikasikan ke katalog."
          : "Gaun dikembalikan ke draf.";
      await refreshAll();
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head
  ><title>{data.dress?.name ?? "Tambah Gaun"} — Admin</title></svelte:head
>
<section class="stack">
  <div class="breadcrumb">
    <a href={resolve("/admin/(protected)/dresses")}
      ><ArrowLeft size={15} /> Katalog Gaun</a
    ><ChevronRight size={12} /><span
      >{data.dress ? "Editor gaun" : "Tambah gaun"}</span
    >
  </div>
  <div class="spread">
    <h1 class="section-title">{data.dress?.name ?? "Tambah Gaun"}</h1>
    {#if data.dress && tab !== "images"}
      <button class="button" type="button" onclick={() => switchTab("images")}
        ><ImagePlus size={17} /> Tambah gambar</button
      >
    {/if}
    {#if dirty || anchorDirty}<span class="status"
        >Perubahan belum disimpan</span
      >{/if}
  </div>
  {#if data.dress}
    <nav class="tabs" aria-label="Bagian editor">
      {#each sections as section (section.id)}<button
          type="button"
          aria-current={tab === section.id ? "step" : undefined}
          onclick={() => switchTab(section.id)}>{section.label}</button
        >{/each}
    </nav>{/if}
  {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
  {#if success}<p class="notice success" role="status">{success}</p>{/if}
  {#if tab === "info"}
    <form class="outlined stack" onsubmit={save} novalidate>
      <h2 class="small-title">Informasi dasar</h2>
      <fieldset class="form-grid" disabled={busy}>
        <label class="field"
          >Nama gaun<input
            bind:value={draft.name}
            required
            maxlength="120"
          /></label
        >
        <label class="field"
          >Slug<input
            bind:value={draft.slug}
            placeholder={slugify(draft.name) || "Dibuat dari nama"}
            maxlength="120"
          /></label
        >
        <label class="field"
          >Kategori<select bind:value={draft.categoryId} required
            ><option value={0}>Pilih kategori</option
            >{#each data.categories as category (category.id)}<option
                value={category.id}
                >{category.name}{category.status === "inactive"
                  ? " (nonaktif)"
                  : ""}</option
              >{/each}</select
          ></label
        >
        <label class="field"
          >Status publikasi<select bind:value={draft.status}
            ><option value="draft">Draf</option><option value="active"
              >Aktif</option
            ><option value="inactive">Nonaktif</option></select
          ></label
        >
        <label class="field"
          >Siluet<select bind:value={draft.silhouette}
            >{#each ["bodycon", "mermaid", "a_line", "ball_gown", "empire", "loose"] as value (value)}<option
                {value}>{value.replaceAll("_", " ")}</option
              >{/each}</select
          ></label
        >
        <label class="field wide"
          >Deskripsi<textarea bind:value={draft.description} maxlength="5000"
          ></textarea></label
        >
      </fieldset>
      {#if !data.dress}
        <fieldset class="stack" disabled={busy}>
          <legend class="small-title">Gambar gaun</legend>
          <div class="form-grid">
            <label class="field"
              >Foto katalog (opsional)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                bind:this={catalogInput}
                onchange={(event) =>
                  (catalogFile = event.currentTarget.files?.[0] ?? null)}
              />
            </label>
            <label class="field"
              >Aset fitting (opsional)
              <input
                type="file"
                accept="image/png,image/webp"
                bind:this={fittingInput}
                onchange={(event) =>
                  (fittingFile = event.currentTarget.files?.[0] ?? null)}
              />
            </label>
          </div>
          <p class="small muted">
            Maksimal 8 MB per gambar. Gunakan PNG atau WebP transparan untuk
            aset fitting.
          </p>
        </fieldset>
      {/if}
      {#if draft.status === "active" && !(mainImage && readyAnchor && measuresReady)}<p
          class="notice"
        >
          Status aktif menampilkan gaun dalam kategori aktif. Lengkapi ukuran,
          aset, dan anchor untuk mengaktifkan fitting.
        </p>{/if}
      <div class="flow">
        <button class="button primary" disabled={busy}
          >{busy
            ? savingLabel
            : data.dress
              ? "Simpan gaun"
              : createdDressId
                ? "Lanjutkan unggah"
                : "Buat gaun"}</button
        >
        {#if !data.dress && createdDressId && !busy}
          <a
            class="button"
            href={resolve("/admin/(protected)/dresses/[id]?tab=images", {
              id: String(createdDressId),
            })}>Buka editor gambar</a
          >
        {/if}
      </div>
    </form>
  {:else if data.dress}
    {#if tab === "sizes"}<Measurements
        dressId={data.dress.id}
        items={data.measurements}
      />
    {:else if tab === "images"}<DressImages
        dressId={data.dress.id}
        images={data.images}
      />
    {:else if tab === "anchors"}
      {#if mainImage}
        {#key mainImage.id}<AnchorEditor
            dressId={data.dress.id}
            image={mainImage}
            current={data.anchor}
            measurements={data.measurements}
            onDirty={(value) => (anchorDirty = value)}
          />{/key}
      {:else}<p class="empty">
          Unggah dan aktifkan aset fitting untuk menempatkan anchor. <button
            class="text-link"
            onclick={() => switchTab("images")}>Buka foto dan aset</button
          >
        </p>{/if}
    {:else}
      <div class="outlined stack">
        <h2 class="small-title">Pratinjau dan publikasi</h2>
        <ul class="checklist">
          <li><Check size={17} /> Informasi dasar tersedia</li>
          <li class:missing={!measuresReady}>
            {#if measuresReady}<Check size={17} />{/if}<button
              class="text-link"
              onclick={() => switchTab("sizes")}
              >{measuresReady
                ? "Variasi ukuran tersedia"
                : "Tambahkan variasi ukuran"}</button
            >
          </li>
          <li class:missing={!mainImage}>
            {#if mainImage}<Check size={17} />{/if}<button
              class="text-link"
              onclick={() => switchTab("images")}
              >{mainImage
                ? "Aset fitting utama tersedia"
                : "Tambahkan aset fitting utama"}</button
            >
          </li>
          <li class:missing={!readyAnchor}>
            {#if readyAnchor}<Check size={17} />{/if}<button
              class="text-link"
              onclick={() => switchTab("anchors")}
              >{readyAnchor
                ? "Anchor tersimpan untuk aset utama"
                : "Periksa dan simpan anchor"}</button
            >
          </li>
        </ul>
        {#if data.categories.find((item) => item.id === data.dress?.categoryId)?.status !== "active"}<p
            class="notice"
          >
            Kategori belum aktif. Gaun tidak terlihat di katalog customer sampai
            kategori diaktifkan.
          </p>{/if}
        {#if !(mainImage && readyAnchor && measuresReady)}<p class="notice">
            Gaun aktif dapat tampil di katalog. Fitting tersedia setelah semua
            data di atas lengkap.
          </p>{/if}
        {#if dirty}<p class="notice">
            Simpan perubahan informasi dasar sebelum publikasi.
          </p>{/if}
        <div class="flow">
          {#if data.dress.status === "active"}<a
              class="button"
              href={resolve("/(site)/catalog/[id]", {
                id: String(data.dress.id),
              })}>Buka detail publik <ArrowUpRight size={17} /></a
            ><button
              class="button"
              disabled={busy || dirty}
              onclick={() => publish("draft")}>Kembalikan ke draf</button
            >
          {:else}<button
              class="button primary"
              disabled={busy || dirty}
              onclick={() => publish("active")}
              >{busy ? "Memproses…" : "Publikasikan ke katalog"}</button
            >{/if}
        </div>
      </div>
    {/if}
  {/if}
</section>

<style>
  .breadcrumb a {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
  }
  .tabs {
    border-bottom: 1px solid var(--line);
    display: flex;
    gap: 0.5rem;
    overflow: auto;
  }
  .tabs button {
    padding: 0.65rem 0.8rem;
    white-space: nowrap;
    border-bottom: 2px solid transparent;
    font-size: 0.82rem;
    font-weight: 800;
    min-height: 44px;
  }
  .tabs button[aria-current] {
    color: var(--wine);
    border-color: var(--wine);
  }
  .checklist {
    list-style: none;
    display: grid;
    gap: 0.45rem;
    padding: 0;
  }
  .checklist li {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    color: #344d3c;
  }
  .checklist .missing {
    color: var(--muted);
  }
</style>
