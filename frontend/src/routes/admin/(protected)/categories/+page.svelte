<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import { Plus, Pencil, Search } from "@lucide/svelte";
  import type { PageData } from "./$types";
  import type { Category } from "#lib/types.ts";
  import { message, request } from "#lib/http.ts";
  import { categorySchema, slugify } from "#lib/schemas.ts";
  import Confirm from "#lib/Confirm.svelte";
  let { data }: { data: PageData } = $props();
  let dialog: HTMLDialogElement;
  let search = $state(""),
    page = $state(1),
    busy = $state(false),
    failure = $state(""),
    success = $state("");
  let target = $state<Category | null>(null);
  let draft = $state({
    id: 0,
    name: "",
    slug: "",
    description: "",
    status: "active" as Category["status"],
  });
  let filtered = $derived(
    data.items.filter((item) =>
      item.name
        .toLocaleLowerCase("id")
        .includes(search.trim().toLocaleLowerCase("id")),
    ),
  );
  let pages = $derived(Math.max(1, Math.ceil(filtered.length / 12)));
  let visible = $derived(
    filtered.slice(
      (Math.min(page, pages) - 1) * 12,
      Math.min(page, pages) * 12,
    ),
  );
  async function edit(id?: number) {
    failure = "";
    busy = true;
    try {
      const item = id
        ? (await request<Category>("/admin/categories/" + id, { auth: true }))
            .data
        : null;
      draft = item
        ? { ...item, description: item.description ?? "" }
        : { id: 0, name: "", slug: "", description: "", status: "active" };
      dialog.showModal();
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    failure = "";
    const validated = categorySchema.safeParse({
      ...draft,
      slug: draft.slug || slugify(draft.name),
      description: draft.description || null,
    });
    if (!validated.success) {
      failure = validated.error.issues[0].message;
      return;
    }
    busy = true;
    try {
      await request("/admin/categories" + (draft.id ? "/" + draft.id : ""), {
        method: draft.id ? "PATCH" : "POST",
        body: validated.data,
        auth: true,
      });
      dialog.close();
      success = "Kategori disimpan.";
      await refreshAll();
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
  async function deactivate() {
    if (!target) return;
    await request("/admin/categories/" + target.id, {
      method: "DELETE",
      auth: true,
    });
    success = "Kategori dinonaktifkan.";
    await refreshAll();
  }
</script>

<svelte:head><title>Kategori — Admin</title></svelte:head>
<section class="stack">
  <div class="spread">
    <h1 class="section-title">Kategori</h1>
    <button class="button primary" disabled={busy} onclick={() => edit()}
      ><Plus size={17} /> Tambah kategori</button
    >
  </div>
  <label class="field" style:max-width="360px"
    >Cari kategori
    <div class="flow">
      <Search size={17} /><input
        style:width="auto"
        bind:value={search}
        oninput={() => (page = 1)}
        placeholder="Nama kategori"
      />
    </div></label
  >
  {#if data.error}<p class="notice error" role="alert">
      {data.error}
      <button class="text-link" onclick={() => refreshAll()}>Coba lagi</button>
    </p>{/if}
  {#if success}<p class="notice success toast" role="status">
      {success}
      <button class="text-link" onclick={() => (success = "")}>Tutup</button>
    </p>{/if}
  {#if visible.length}<div class="table-wrap">
      <table>
        <thead
          ><tr
            ><th>Nama kategori</th><th>Slug</th><th>Status</th><th>Tindakan</th
            ></tr
          ></thead
        ><tbody>
          {#each visible as item (item.id)}<tr
              ><th scope="row">{item.name}</th><td>{item.slug}</td><td
                ><span class="status" class:ready={item.status === "active"}
                  >{item.status === "active" ? "Aktif" : "Nonaktif"}</span
                ></td
              ><td
                ><div class="flow">
                  <button
                    class="icon-button"
                    aria-label={"Edit " + item.name}
                    onclick={() => edit(item.id)}><Pencil size={16} /></button
                  >{#if item.status === "active"}<button
                      class="button danger"
                      onclick={() => (target = item)}>Nonaktifkan</button
                    >{/if}
                </div></td
              ></tr
            >{/each}
        </tbody>
      </table>
    </div>{:else}<p class="empty">Kategori tidak ditemukan.</p>{/if}
  {#if pages > 1}<div class="flow">
      <button class="button" disabled={page <= 1} onclick={() => page--}
        >Sebelumnya</button
      ><span class="small">{Math.min(page, pages)}/{pages}</span><button
        class="button"
        disabled={page >= pages}
        onclick={() => page++}>Berikutnya</button
      >
    </div>{/if}
  <dialog bind:this={dialog} aria-labelledby="category-title">
    <div class="dialog-inner">
      <h2 class="small-title" id="category-title">
        {draft.id ? "Ubah kategori" : "Tambah kategori"}
      </h2>
      <form class="stack" onsubmit={save} novalidate>
        <label class="field"
          >Nama kategori<input
            bind:value={draft.name}
            maxlength="120"
            required
          /></label
        >
        <label class="field"
          >Slug<input
            bind:value={draft.slug}
            placeholder={slugify(draft.name) || "Dibuat dari nama"}
          /></label
        >
        <label class="field"
          >Deskripsi<textarea bind:value={draft.description} maxlength="5000"
          ></textarea></label
        >
        <label class="field"
          >Status<select bind:value={draft.status}
            ><option value="active">Aktif</option><option value="inactive"
              >Nonaktif</option
            ></select
          ></label
        >
        {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
        <div class="flow">
          <button
            class="button"
            type="button"
            disabled={busy}
            onclick={() => dialog.close()}>Batal</button
          ><button class="button primary" disabled={busy}
            >{busy ? "Menyimpan…" : "Simpan kategori"}</button
          >
        </div>
      </form>
    </div>
  </dialog>
  {#if failure && !busy}<div class="sr-only" role="status">{failure}</div>{/if}
  {#if target}<Confirm
      prompt={"Nonaktifkan kategori " +
        target.name +
        "? Gaun dalam kategori ini akan disembunyikan dari katalog."}
      action={deactivate}
      onClose={() => (target = null)}
    />{/if}
</section>
