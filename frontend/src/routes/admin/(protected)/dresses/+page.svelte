<script lang="ts">
  import { resolve } from "$app/paths";

  import type { PageData } from "./$types";
  import type { Dress } from "#lib/types.ts";
  import { goto, refreshAll } from "$app/navigation";
  import { Plus, Pencil, Search, Shirt } from "@lucide/svelte";
  import { sorts } from "#lib/catalog.ts";
  import { publicImage, query, request } from "#lib/http.ts";
  import Pagination from "#lib/Pagination.svelte";
  import Confirm from "#lib/Confirm.svelte";
  let { data }: { data: PageData } = $props();
  let target = $state<Dress | null>(null);
  let success = $state("");
  const href = (page: number) => query({ ...data.filters, page });
  function filter(e: SubmitEvent) {
    e.preventDefault();
    const f = new FormData(e.currentTarget as HTMLFormElement);
    void goto(
      resolve(
        `/admin/(protected)/dresses${query(Object.fromEntries([...f].map(([k, v]) => [k, String(v)])))}`,
      ),
      { reset: false },
    );
  }
  async function deactivate() {
    if (!target) return;
    await request("/admin/dresses/" + target.id, {
      method: "DELETE",
      auth: true,
    });
    success = "Gaun dinonaktifkan.";
    await refreshAll();
  }
  const statusLabel = { active: "Aktif", inactive: "Nonaktif", draft: "Draf" };
</script>

<svelte:head><title>Katalog Gaun — Admin</title></svelte:head>
<section class="stack">
  <div class="spread">
    <h1 class="section-title">Katalog Gaun</h1>
    <a
      class="button primary"
      href={resolve("/admin/(protected)/dresses/[id]", { id: "new" })}
      ><Plus size={17} /> Tambah gaun</a
    >
  </div>
  {#key JSON.stringify(data.filters)}
    <form onsubmit={filter} class="outlined list-filter">
      <label class="field"
        >Cari gaun<input
          name="search"
          value={data.filters.search}
          maxlength="120"
          placeholder="Nama gaun"
        /></label
      >
      <label class="field"
        >Kategori<select name="categoryId" value={data.filters.categoryId ?? ""}
          ><option value="">Semua kategori</option
          >{#each data.groups as category (category.id)}<option
              value={category.id}>{category.name}</option
            >{/each}</select
        ></label
      >
      <label class="field"
        >Status<select name="status" value={data.filters.status}
          ><option value="">Semua status</option><option value="draft"
            >Draf</option
          ><option value="active">Aktif</option><option value="inactive"
            >Nonaktif</option
          ></select
        ></label
      >
      <label class="field"
        >Urutkan<select name="sort" value={data.filters.sort}
          >{#each [...sorts, { value: "updatedAt:desc", label: "Terakhir diubah" }] as sort (sort.value)}<option
              value={sort.value}>{sort.label}</option
            >{/each}</select
        ></label
      >
      <button class="button" type="submit"><Search size={16} /> Filter</button>
    </form>{/key}
  {#if data.error}<p class="notice error" role="alert">
      {data.error}
      <button class="text-link" onclick={() => refreshAll()}>Coba lagi</button>
    </p>
  {:else if data.items.length}
    <div class="table-wrap">
      <table>
        <thead
          ><tr
            ><th>Gaun</th><th>Kategori</th><th>Status</th><th>Fitting</th><th
              >Tindakan</th
            ></tr
          ></thead
        ><tbody>
          {#each data.items as item (item.id)}<tr
              ><th scope="row"
                ><div class="name">
                  {#if item.images?.[0]}<img
                      src={publicImage(item.images[0].imageUrl, 120)}
                      alt=""
                      loading="lazy"
                    />{:else}<Shirt size={20} />{/if}<a
                    href={resolve("/admin/(protected)/dresses/[id]", {
                      id: String(item.id),
                    })}>{item.name}</a
                  >
                </div></th
              ><td
                >{data.groups.find((cat) => cat.id === item.categoryId)?.name ??
                  "—"}</td
              ><td>{statusLabel[item.status]}</td><td
                ><span class:ready={item.fittingReady} class="status"
                  >{item.fittingReady ? "Siap" : "Belum lengkap"}</span
                ></td
              ><td
                ><div class="flow">
                  <a
                    class="icon-button"
                    href={resolve("/admin/(protected)/dresses/[id]", {
                      id: String(item.id),
                    })}
                    aria-label={"Edit " + item.name}><Pencil size={16} /></a
                  >{#if item.status !== "inactive"}<button
                      class="button danger"
                      onclick={() => (target = item)}>Nonaktifkan</button
                    >{/if}
                </div></td
              ></tr
            >{/each}
        </tbody>
      </table>
    </div>
    <Pagination route="/admin/(protected)/dresses" meta={data.meta} {href} />
  {:else}<p class="empty">Belum ada gaun yang cocok dengan filter.</p>{/if}
  {#if success}<p class="notice success toast" role="status">
      {success}
      <button class="text-link" onclick={() => (success = "")}>Tutup</button>
    </p>{/if}
  {#if target}<Confirm
      prompt={"Nonaktifkan " + target.name + " dari katalog?"}
      action={deactivate}
      onClose={() => (target = null)}
    />{/if}
</section>

<style>
  .list-filter {
    display: grid;
    grid-template-columns:
      minmax(150px, 1.5fr) repeat(3, minmax(105px, 1fr))
      auto;
    gap: 0.75rem;
    align-items: end;
  }
  .name {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 140px;
  }
  .name img {
    width: 40px;
    height: 50px;
    object-fit: contain;
    background: var(--sand);
  }
  td .flow {
    flex-wrap: nowrap;
  }
  @media (max-width: 980px) {
    .list-filter {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
