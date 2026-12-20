<script lang="ts">
  import { onMount } from "svelte";
  import { track } from "./activity";
  import { resolve } from "$app/paths";

  import { ArrowUpRight, Shirt } from "@lucide/svelte";
  import { publicImage } from "./http";
  import type { Dress } from "./types";
  let {
    dress,
  }: {
    dress: Pick<Dress, "id" | "name" | "images" | "category" | "fittingReady">;
  } = $props();
  onMount(() => {
    void track(dress.id, "product_view", undefined, undefined, {
      source: "catalog",
      action: "impression",
    }).catch(() => {});
  });
  let failed = $state(""),
    original = $state("");
  let image = $derived(dress.images?.[0]);
</script>

<article>
  <a
    class="media"
    href={resolve("/(site)/catalog/[id]", { id: String(dress.id) })}
    aria-label={"Lihat " + dress.name}
  >
    {#if image && failed !== image.imageUrl}
      <img
        src={original === image.imageUrl
          ? image.imageUrl
          : publicImage(image.imageUrl, 640)}
        alt={dress.name}
        loading="lazy"
        decoding="async"
        width={image.width}
        height={image.height}
        onerror={() => {
          if (!image) return;
          if (
            original !== image.imageUrl &&
            publicImage(image.imageUrl, 640) !== image.imageUrl
          )
            original = image.imageUrl;
          else failed = image.imageUrl;
        }}
      />
    {:else}
      <div class="stack muted" style:justify-items="center">
        <Shirt size={26} strokeWidth={1.3} /><span class="small"
          >Foto belum tersedia</span
        >
      </div>
    {/if}
  </a>
  <div class="caption">
    <div>
      {#if dress.category}<p class="small muted">{dress.category.name}</p>{/if}
      <h3>
        <a href={resolve("/(site)/catalog/[id]", { id: String(dress.id) })}
          >{dress.name}</a
        >
      </h3>
    </div>
    <a
      class="icon-button"
      href={resolve("/(site)/catalog/[id]", { id: String(dress.id) })}
      aria-label={"Detail " + dress.name}><ArrowUpRight size={19} /></a
    >
  </div>
  {#if dress.fittingReady}<a
      class="text-link"
      href={resolve(`/(site)/fitting?dress=${dress.id}`)}
      >Coba gaun <ArrowUpRight size={14} /></a
    >{/if}
</article>

<style>
  .caption {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    margin: 0.7rem 0 0.55rem;
  }
  .caption h3 {
    font: 650 clamp(1.5rem, 2.6vw, 2rem)/0.98 var(--serif);
  }
  .caption a.icon-button {
    background: transparent;
    border: 0;
  }
  .media img {
    object-fit: contain;
    padding: 7%;
  }
  .text-link {
    margin-bottom: 0.5rem;
  }
</style>
