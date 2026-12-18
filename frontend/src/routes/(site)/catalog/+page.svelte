<script lang="ts">
  import { resolve } from "$app/paths";

  import { goto, refreshAll } from "$app/navigation";
  import { navigating } from "$app/state";
  import { onDestroy, onMount } from "svelte";
  import { Search } from "@lucide/svelte";
  import { brand, query } from "#lib/http.ts";
  import { sorts } from "#lib/catalog.ts";
  import DressCard from "#lib/DressCard.svelte";
  import Pagination from "#lib/Pagination.svelte";
  import type { PageData } from "./$types";
  let { data }: { data: PageData } = $props();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hydrated = $state(false);
  onMount(() => {
    hydrated = true;
  });
  function submit(event: SubmitEvent) {
    event.preventDefault();
    update(new FormData(event.currentTarget as HTMLFormElement));
  }
  function update(form: FormData) {
    clearTimeout(timer);
    void goto(
      resolve(
        `/(site)/catalog${query(Object.fromEntries([...form].map(([k, v]) => [k, String(v)])))}`,
      ),
      { reset: false },
    );
  }
  function debounce(event: Event) {
    clearTimeout(timer);
    const input = event.currentTarget as HTMLInputElement;
    const form = input.form;
    if (form) timer = setTimeout(() => update(new FormData(form)), 340);
  }
  onDestroy(() => clearTimeout(timer));
  const href = (page: number) =>
    query({ ...data.filters, status: undefined, page });
</script>

<svelte:head
  ><title>Koleksi Gaun — {brand.name}</title><meta
    name="description"
    content="Temukan gaun berdasarkan kategori dan ketersediaan fitting 2D."
  /></svelte:head
>
<section class="wrap content stack">
  <div class="stack">
    <p class="eyebrow">Lookbook</p>
    <h1 class="page-title">Koleksi Gaun</h1>
    <p class="lede">
      Temukan siluet yang menarik bagi Anda, lalu lihat detail atau coba di
      studio fitting.
    </p>
  </div>
  <form class="filters" method="GET" action="/catalog" onsubmit={submit}>
    <label class="field"
      >Cari gaun<input
        name="search"
        disabled={!hydrated}
        value={data.filters.search}
        maxlength="120"
        placeholder="Nama gaun"
        oninput={debounce}
      /></label
    >
    <label class="field"
      >Kategori<select
        name="categoryId"
        disabled={!hydrated}
        value={data.filters.categoryId ?? ""}
        onchange={(event) => {
          const form = event.currentTarget.form;
          if (form) update(new FormData(form));
        }}
        ><option value="">Semua kategori</option
        >{#each data.categories as category (category.id)}<option
            value={category.id}>{category.name}</option
          >{/each}</select
      ></label
    >
    <label class="field"
      >Urutkan<select
        name="sort"
        disabled={!hydrated}
        value={data.filters.sort}
        onchange={(event) => {
          const form = event.currentTarget.form;
          if (form) update(new FormData(form));
        }}
        >{#each sorts as sort (sort.value)}<option value={sort.value}
            >{sort.label}</option
          >{/each}</select
      ></label
    >
    <label class="field"
      >Fitting<select
        name="fittingReady"
        disabled={!hydrated}
        value={data.filters.fittingReady}
        onchange={(event) => {
          const form = event.currentTarget.form;
          if (form) update(new FormData(form));
        }}
        ><option value="">Semua gaun</option><option value="true"
          >Siap dicoba</option
        ><option value="false">Belum siap</option></select
      ></label
    >
    <button class="button primary" type="submit" disabled={!hydrated}
      ><Search size={17} /> Cari</button
    >
  </form>
  {#if data.filterError}<p class="notice error" role="alert">
      Filter kategori: {data.filterError}
    </p>{/if}
  {#if navigating.to?.url.pathname === "/catalog"}
    <div class="grid" aria-label="Memuat gaun" aria-busy="true">
      {#each [1, 2, 3, 4] as number (number)}<div
          class="skeleton media"
        ></div>{/each}
    </div>
  {:else if data.error}
    <div class="notice error" role="alert">
      {data.error}
      <button class="text-link" onclick={() => refreshAll()}>Coba lagi</button>
    </div>
  {:else if data.items.length}
    <p class="small muted">
      {data.meta?.total ?? data.items.length} gaun ditemukan
    </p>
    <div class="grid">
      {#each data.items as dress (dress.id)}<DressCard {dress} />{/each}
    </div>
    <Pagination route="/(site)/catalog" meta={data.meta} {href} />
  {:else}<div class="empty">
      Belum ada gaun yang cocok dengan pencarian. <a
        class="text-link"
        href={resolve("/(site)/catalog")}>Hapus filter</a
      >
    </div>{/if}
</section>

<style>
  .filters {
    display: grid;
    grid-template-columns:
      minmax(160px, 2fr) repeat(3, minmax(105px, 1fr))
      auto;
    align-items: end;
    gap: 0.8rem;
    border-block: 1px solid var(--line);
    padding-block: 1rem;
  }
  .filters .button {
    min-height: 43px;
  }
  @media (max-width: 720px) {
    .filters {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .filters :first-child {
      grid-column: 1/-1;
    }
  }
</style>
