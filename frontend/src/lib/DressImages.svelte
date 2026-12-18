<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import { ImagePlus, Trash2 } from "@lucide/svelte";
  import type { DressImage } from "./types";
  import { message, request } from "./http";
  import {
    dressImageError,
    uploadDressImage,
    validateDressImage,
  } from "./dress-image-upload";
  import Confirm from "./Confirm.svelte";
  let { dressId, images }: { dressId: number; images: DressImage[] } = $props();
  let file = $state<File | null>(null),
    preview = $state(""),
    type = $state<DressImage["imageType"]>("catalog"),
    replace = $state(false),
    busy = $state(false),
    failure = $state(""),
    success = $state("");
  let dimensions = $state(""),
    drop = $state(false),
    target = $state<DressImage | null>(null),
    replacing = $state(false);
  let root = $derived("/admin/dresses/" + dressId + "/images");
  let mainFitting = $derived(
    images.find((image) => image.imageType === "fitting" && image.isPrimary),
  );
  const groups = [
    { type: "catalog", name: "Foto katalog" },
    { type: "fitting", name: "Aset fitting" },
  ] as const;
  function select(value: File | undefined) {
    failure = "";
    dimensions = "";
    file = null;
    preview = "";
    if (!value) return;
    const problem = validateDressImage(value, type);
    if (problem) {
      failure = problem;
      return;
    }
    file = value;
    preview = URL.createObjectURL(value);
  }
  $effect(() => {
    const src = preview;
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  });
  function onDrop(event: DragEvent) {
    event.preventDefault();
    drop = false;
    select(event.dataTransfer?.files[0]);
  }
  function submit(event: SubmitEvent) {
    event.preventDefault();
    failure = "";
    if (!file) {
      failure = "Pilih gambar yang akan diunggah.";
      return;
    }
    const problem = validateDressImage(file, type);
    if (problem) {
      failure = problem;
      return;
    }
    if (type === "fitting" && replace && mainFitting) {
      replacing = true;
      return;
    }
    void upload();
  }
  async function upload() {
    if (!file) return;
    busy = true;
    failure = "";
    success = "";
    try {
      const result = await uploadDressImage(dressId, file, type, {
        primary:
          type === "fitting" ||
          !images.some((image) => image.imageType === type && image.isPrimary),
        replaceId: type === "fitting" && replace ? mainFitting?.id : undefined,
      });
      success =
        type === "fitting"
          ? "Aset fitting tersimpan. Periksa dan simpan ulang anchor untuk aset aktif."
          : "Foto katalog tersimpan.";
      if (result.data.storageCleanupPending)
        success += " Pembersihan penyimpanan lama tertunda.";
      file = null;
      preview = "";
      dimensions = "";
      replace = false;
      await refreshAll();
    } catch (error) {
      failure = dressImageError(error);
      if (replacing) throw error;
    } finally {
      busy = false;
    }
  }
  async function update(
    image: DressImage,
    body: { isPrimary?: boolean; sortOrder?: number },
  ) {
    failure = "";
    busy = true;
    try {
      await request(root + "/" + image.id, {
        method: "PATCH",
        body,
        auth: true,
      });
      success =
        image.imageType === "fitting"
          ? "Aset aktif diperbarui. Periksa anchor."
          : "Metadata foto disimpan.";
      await refreshAll();
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
  async function remove() {
    if (!target) return;
    const result = await request<{ storageCleanupPending: boolean }>(
      root + "/" + target.id,
      { method: "DELETE", auth: true },
    );
    success = result.data.storageCleanupPending
      ? "Gambar dihapus dari gaun. Pembersihan storage tertunda."
      : "Gambar berhasil dihapus.";
    await refreshAll();
  }
</script>

<section class="stack">
  <h2 class="small-title">Foto dan Aset Fitting</h2>
  {#if failure}<p class="notice error" role="alert">
      {failure}
    </p>{/if}{#if success}<p class="notice success" role="status">
      {success}
    </p>{/if}
  <form class="outlined stack" onsubmit={submit}>
    <div class="form-grid">
      <label class="field"
        >Jenis gambar<select bind:value={type}
          ><option value="catalog">Foto katalog</option><option value="fitting"
            >Aset fitting transparan</option
          ></select
        ></label
      >
      {#if type === "fitting" && mainFitting}<label class="flow small"
          ><input type="checkbox" bind:checked={replace} /> Ganti dan hapus aset fitting
          utama sebelumnya</label
        >{/if}
    </div>
    <label
      class="dropzone field"
      class:drop
      ondragover={(e) => {
        e.preventDefault();
        drop = true;
      }}
      ondragleave={() => (drop = false)}
      ondrop={onDrop}
    >
      <ImagePlus size={24} />
      <span>Tarik gambar ke area ini atau pilih file</span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onchange={(event) => select(event.currentTarget.files?.[0])}
      />
    </label>
    {#if preview && file}<div class="flow">
        <img
          class="file-preview checker"
          src={preview}
          alt="Pratinjau unggahan"
          onload={(event) =>
            (dimensions =
              (event.currentTarget as HTMLImageElement).naturalWidth +
              " × " +
              (event.currentTarget as HTMLImageElement).naturalHeight +
              " piksel")}
        />
        <p class="small muted">{file.name} · {file.type} {dimensions}</p>
      </div>{/if}
    <p class="small muted">
      JPG, PNG, atau WebP. Maksimal 8 MB dan 4096 piksel per sisi. Aset fitting
      harus memiliki transparansi.
    </p>
    <div>
      <button class="button primary" type="submit" disabled={busy || !file}
        >{busy ? "Memproses…" : "Unggah gambar"}</button
      >
    </div>
  </form>
  {#each groups as group (group.type)}
    {@const matching = images.filter((image) => image.imageType === group.type)}
    <section class="stack">
      <h3 class="small-title">{group.name}</h3>
      {#if matching.length}<div class="gallery-grid">
          {#each matching as image (image.id)}
            <article class="outlined stack">
              <div class="image" class:checker={group.type === "fitting"}>
                <img src={image.imageUrl} alt={group.name} loading="lazy" />
              </div>
              <p class="small muted">
                {image.width} × {image.height} piksel{#if image.isPrimary}
                  · Utama{/if}
              </p>
              <form
                class="flow"
                onsubmit={(event) => {
                  event.preventDefault();
                  const order = Number(
                    new FormData(event.currentTarget as HTMLFormElement).get(
                      "order",
                    ),
                  );
                  if (Number.isInteger(order) && order >= 0 && order <= 1000)
                    void update(image, { sortOrder: order });
                }}
              >
                <label class="field order"
                  >Urutan<input
                    name="order"
                    type="number"
                    min="0"
                    max="1000"
                    value={image.sortOrder}
                  /></label
                ><button class="button" type="submit" disabled={busy}
                  >Simpan urutan</button
                >
              </form>
              <div class="flow">
                {#if !image.isPrimary}<button
                    class="button"
                    disabled={busy}
                    onclick={() => update(image, { isPrimary: true })}
                    >Jadikan utama</button
                  >{/if}<button
                  class="icon-button"
                  disabled={busy}
                  aria-label={"Hapus " + group.name + " " + image.id}
                  onclick={() => (target = image)}><Trash2 size={16} /></button
                >
              </div>
            </article>
          {/each}
        </div>
      {:else}<p class="empty">Belum ada {group.name.toLowerCase()}.</p>{/if}
    </section>
  {/each}
</section>
{#if target}<Confirm
    prompt={"Hapus gambar " + target.id + " dari gaun?"}
    action={remove}
    onClose={() => (target = null)}
  />{/if}
{#if replacing}<Confirm
    prompt="Ganti aset fitting utama dan hapus gambar sebelumnya? Anda perlu menyimpan ulang anchor."
    action={upload}
    onClose={() => (replacing = false)}
  />{/if}

<style>
  .dropzone {
    align-content: center;
    justify-items: center;
    min-height: 126px;
    padding: 0.9rem;
    border: 1px dashed #ae9285;
    background: #f6efe9;
    text-align: center;
  }
  .dropzone.drop {
    background: #f0e1e4;
    border-color: var(--wine);
  }
  .dropzone input {
    max-width: 340px;
  }
  .file-preview {
    width: 80px;
    height: 90px;
    object-fit: contain;
  }
  .image {
    height: 150px;
    background-color: #eee5dd;
    display: grid;
    place-items: center;
  }
  .image img {
    height: 100%;
    max-height: 150px;
    width: 100%;
    object-fit: contain;
  }
  .order {
    max-width: 90px;
  }
  form.flow {
    align-items: end;
  }
  .gallery-grid {
    grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  }
</style>
