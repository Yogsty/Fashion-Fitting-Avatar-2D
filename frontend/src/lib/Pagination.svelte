<script lang="ts">
  import { resolve } from "$app/paths";

  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import type { PageMeta } from "./types";
  let {
    meta,
    route,
    href,
  }: {
    meta: PageMeta | undefined;
    route: "/(site)/catalog" | "/admin/(protected)/dresses";
    href: (page: number) => "" | `?${string}`;
  } = $props();
</script>

{#if meta && meta.totalPages > 1}<nav class="flow" aria-label="Halaman hasil">
    {#if meta.page > 1}<a
        class="icon-button"
        href={resolve(`${route}${href(meta.page - 1)}`)}
        aria-label="Halaman sebelumnya"><ChevronLeft size={18} /></a
      >{/if}
    <span class="small muted" aria-current="page"
      >Halaman {meta.page} dari {meta.totalPages}</span
    >
    {#if meta.page < meta.totalPages}<a
        class="icon-button"
        href={resolve(`${route}${href(meta.page + 1)}`)}
        aria-label="Halaman berikutnya"><ChevronRight size={18} /></a
      >{/if}
  </nav>{/if}
