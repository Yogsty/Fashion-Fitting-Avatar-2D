<script lang="ts">
  import { resolve } from "$app/paths";

  import type { PageData } from "./$types";
  import { brand, publicImage } from "#lib/http.ts";
  import { ArrowUpRight, ChevronRight, Shirt } from "@lucide/svelte";
  import { track } from "#lib/activity.ts";
  let { data }: { data: PageData } = $props();
  let selected = $state(0);
  let failed = $state(""),
    original = $state("");
  let seen = 0;
  let dress = $derived(data.dress);
  let image = $derived(dress.images?.[selected] ?? dress.images?.[0]);
  $effect(() => {
    if (seen !== dress.id) {
      seen = dress.id;
      selected = 0;
      void track(dress.id, "product_view", undefined, undefined, {
        source: "catalog",
        action: "detail",
      }).catch(() => {});
    }
  });
</script>

<svelte:head
  ><title>{dress.name} — {brand.name}</title><meta
    name="description"
    content={dress.description ?? "Detail " + dress.name}
  /><meta
    property="og:title"
    content={dress.name}
  />{#if dress.images?.[0]}<meta
      property="og:image"
      content={dress.images[0].imageUrl}
    />{/if}</svelte:head
>
<section class="wrap content">
  <div class="breadcrumb">
    <a href={resolve("/(site)")}>Beranda</a><ChevronRight size={13} /><a
      href={resolve("/(site)/catalog")}>Koleksi</a
    ><ChevronRight size={13} /><span>{dress.name}</span>
  </div>
  <div class="detail">
    <div class="stack">
      <div class="media detail-image">
        {#if image && failed !== image.imageUrl}<img
            src={original === image.imageUrl
              ? image.imageUrl
              : publicImage(image.imageUrl, 1200)}
            alt={dress.name}
            width={image.width}
            height={image.height}
            onerror={() => {
              if (!image) return;
              if (
                original !== image.imageUrl &&
                publicImage(image.imageUrl, 1200) !== image.imageUrl
              )
                original = image.imageUrl;
              else failed = image.imageUrl;
            }}
          />{:else}<div class="stack muted" style:justify-items="center">
            <Shirt size={32} /> Foto belum tersedia
          </div>{/if}
      </div>
      {#if (dress.images?.length ?? 0) > 1}<div class="flow">
          {#each dress.images ?? [] as image, i (image.id)}<button
              class="thumb"
              aria-label={"Foto " + (i + 1)}
              aria-pressed={i === selected}
              onclick={() => (selected = i)}
              ><img
                src={publicImage(image.imageUrl, 160)}
                alt=""
                loading="lazy"
              /></button
            >{/each}
        </div>{/if}
    </div>
    <div class="stack detail-info">
      <p class="eyebrow">{dress.category?.name ?? "Koleksi"}</p>
      <h1 class="page-title">{dress.name}</h1>
      {#if dress.description}<p class="lede">{dress.description}</p>{/if}
      <p class:ready={dress.fittingReady} class="status">
        {dress.fittingReady
          ? "Siap dicoba di studio fitting"
          : "Fitting virtual belum tersedia"}
      </p>
      <div>
        {#if dress.fittingReady}<a
            class="button primary"
            href={resolve(`/(site)/fitting?dress=${dress.id}`)}
            >Coba Gaun Ini <ArrowUpRight size={18} /></a
          >{:else}<button type="button" class="button" disabled
            >Coba Gaun Ini</button
          >{/if}
      </div>
      <hr class="divider" />
      <h2 class="small-title">Ukuran gaun</h2>
      {#if dress.measurements?.length}
        <div class="table-wrap">
          <table>
            <thead
              ><tr
                ><th>Ukuran</th><th>Dada</th><th>Pinggang</th><th>Pinggul</th
                ><th>Panjang</th></tr
              ></thead
            ><tbody
              >{#each dress.measurements as size (size.id)}<tr
                  ><th scope="row">{size.sizeLabel}</th><td>{size.bustCm} cm</td
                  ><td>{size.waistCm === null ? "—" : size.waistCm + " cm"}</td
                  ><td>{size.hipCm === null ? "—" : size.hipCm + " cm"}</td><td
                    >{size.lengthCm} cm</td
                  ></tr
                >{/each}</tbody
            >
          </table>
        </div>
        <p class="small muted">
          Angka di atas adalah ukuran fisik gaun. Gunakan studio untuk
          rekomendasi berdasarkan ukuran tubuh.
        </p>
      {:else}<p class="empty">Variasi ukuran belum ditambahkan.</p>{/if}
    </div>
  </div>
</section>

<style>
  .detail {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: clamp(1.5rem, 5vw, 6rem);
    align-items: start;
  }
  .detail-image {
    aspect-ratio: 5/6;
  }
  .detail-image img {
    padding: 6%;
  }
  .detail-info {
    padding-block: 1.8rem;
  }
  .thumb {
    width: 62px;
    aspect-ratio: 4/5;
    border: 1px solid var(--line);
    background: var(--sand);
  }
  .thumb[aria-pressed="true"] {
    border: 2px solid var(--wine);
  }
  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  @media (max-width: 700px) {
    .detail {
      grid-template-columns: 1fr;
    }
    .detail-info {
      padding-block: 0.3rem;
    }
  }
</style>
