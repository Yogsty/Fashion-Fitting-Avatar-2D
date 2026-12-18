<script lang="ts">
  import { resolve } from "$app/paths";
  import type { PageData } from "./$types";
  import { refreshAll } from "$app/navigation";
  import { ArrowUpRight } from "@lucide/svelte";
  import AnalyticsView from "#lib/AnalyticsView.svelte";
  let { data }: { data: PageData } = $props();
</script>

<svelte:head><title>Dashboard Admin</title></svelte:head>
<section class="stack">
  <header class="spread">
    <div>
      <p class="eyebrow">Ringkasan atelier</p>
      <h1 class="section-title">Dashboard</h1>
    </div>
    <a class="button" href={resolve("/admin/(protected)/analytics")}
      >Lihat statistik <ArrowUpRight size={17} /></a
    >
  </header>
  {#if data.stats}<AnalyticsView data={data.stats} />{:else}<p
      class="notice error"
      role="alert"
    >
      {data.error}
      <button class="text-link" onclick={() => refreshAll()}>Coba lagi</button>
    </p>{/if}
</section>
