<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { ArrowLeft } from "@lucide/svelte";
</script>

<svelte:head><title>Halaman tidak tersedia</title></svelte:head>
<main class="wrap content stack">
  <p class="eyebrow">{page.status}</p>
  <h1 class="page-title">
    {page.status === 404
      ? "Halaman tidak ditemukan"
      : "Halaman belum dapat dibuka"}
  </h1>
  <p class="lede">{page.error?.message}</p>
  <div>
    <a class="button primary" href={resolve("/(site)")}
      ><ArrowLeft size={17} /> Beranda</a
    >
  </div>
</main>
