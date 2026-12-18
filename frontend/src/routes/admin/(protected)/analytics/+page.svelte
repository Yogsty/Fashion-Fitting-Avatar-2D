<script lang="ts">
  import { resolve } from "$app/paths";
  import type { PageData } from "./$types";
  import { goto, refreshAll } from "$app/navigation";
  import { query } from "#lib/http.ts";
  import AnalyticsView from "#lib/AnalyticsView.svelte";
  let { data }: { data: PageData } = $props();
  function filter(e: SubmitEvent) {
    e.preventDefault();
    const form = new FormData(e.currentTarget as HTMLFormElement);
    void goto(
      resolve(
        `/admin/(protected)/analytics${query({ startDate: String(form.get("startDate") ?? ""), endDate: String(form.get("endDate") ?? "") })}`,
      ),
      { reset: false },
    );
  }
</script>

<svelte:head><title>Statistik Fitting — Admin</title></svelte:head>
<section class="stack">
  <h1 class="section-title">Statistik Fitting</h1>
  <form class="flow outlined" onsubmit={filter}>
    <label class="field"
      >Tanggal mulai<input
        type="date"
        name="startDate"
        value={data.startDate}
      /></label
    ><label class="field"
      >Tanggal akhir<input
        type="date"
        name="endDate"
        value={data.endDate}
      /></label
    >
    <div class="flow" style:align-self="end">
      <button class="button primary">Terapkan</button><a
        class="button"
        href={resolve("/admin/(protected)/analytics")}>Reset</a
      >
    </div>
  </form>
  {#if data.stats}<AnalyticsView data={data.stats} detail />{:else}<p
      class="notice error"
      role="alert"
    >
      {data.error}
      <button class="text-link" onclick={() => refreshAll()}>Coba lagi</button>
    </p>{/if}
</section>
