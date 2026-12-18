<script lang="ts">
  import { resolve } from "$app/paths";

  import type { PageData } from "./$types";
  import { brand } from "#lib/http.ts";
  import DressCard from "#lib/DressCard.svelte";
  import {
    ArrowRight,
    ArrowUpRight,
    Ruler,
    ScanLine,
    Shirt,
  } from "@lucide/svelte";
  let { data }: { data: PageData } = $props();
  const steps = [
    {
      title: "Masukkan ukuran",
      icon: Ruler,
      text: "Gunakan tinggi, berat, dan lingkar tubuh Anda.",
    },
    {
      title: "Bentuk avatar",
      icon: ScanLine,
      text: "Lihat proporsi tubuh dalam ilustrasi 2D.",
    },
    {
      title: "Coba gaun",
      icon: Shirt,
      text: "Ganti koleksi dan temukan rekomendasi ukuran.",
    },
  ];
</script>

<svelte:head
  ><title>{brand.name} — Atelier Fitting Virtual</title><meta
    name="description"
    content="Jelajahi koleksi gaun dan coba secara virtual pada avatar 2D dari ukuran tubuh Anda."
  /><meta
    property="og:title"
    content={brand.name + " — Atelier Fitting Virtual"}
  /><meta property="og:image" content="/images/editorial.webp" /></svelte:head
>
<section class="hero wrap">
  <div class="intro">
    <p class="eyebrow"><span></span> Atelier fitting virtual</p>
    <h1>Temukan gaun.<br /><em>Lihat siluetnya.</em></h1>
    <p class="lede">
      Jelajahi koleksi, bentuk avatar 2D dari ukuran tubuh Anda, lalu coba gaun
      pilihan sebelum menentukan gaya.
    </p>
    <div class="flow actions">
      <a class="button primary" href={resolve("/(site)/fitting")}
        >Mulai Fitting <ArrowUpRight size={18} /></a
      ><a class="button" href={resolve("/(site)/catalog")}
        >Lihat Koleksi <ArrowRight size={17} /></a
      >
    </div>
  </div>
  <figure class="hero-photo">
    <img
      src="/images/editorial.webp"
      alt="Editorial gaun satin teal di studio berlengkung"
      fetchpriority="high"
      width="1122"
      height="1402"
    />
  </figure>
</section>
<section class="collection wrap">
  <div class="spread ruling">
    <div>
      <p class="eyebrow">Lookbook</p>
      <h2 class="section-title">Koleksi pilihan</h2>
    </div>
    <a class="text-link" href={resolve("/(site)/catalog")}
      >Lihat semua gaun <ArrowUpRight size={17} /></a
    >
  </div>
  {#if data.error}<p class="notice error">
      {data.error}
      <a class="text-link" href={resolve("/(site)/catalog")}>Coba lagi</a>
    </p>
  {:else if data.dresses.length}<div
      class="grid lookbook"
      class:single={data.dresses.length === 1}
    >
      {#each data.dresses as dress (dress.id)}<DressCard
          {dress}
        />{/each}{#if data.dresses.length === 1 && data.dresses[0].description}<div
          class="single-notes stack"
        >
          <p class="lede">{data.dresses[0].description}</p>
        </div>{/if}
    </div>
  {:else}<p class="empty">Belum ada koleksi gaun.</p>{/if}
</section>
<section class="how">
  <div class="wrap how-grid">
    <div>
      <p class="eyebrow">Panduan fitting</p>
      <h2 class="section-title">Dari ukuran<br />ke siluet.</h2>
      <a class="text-link" href={resolve("/(site)/fitting")}
        >Buka studio fitting <ArrowUpRight size={17} /></a
      >
    </div>
    <div>
      {#each steps as step (step.title)}<div class="step">
          <step.icon size={26} strokeWidth={1.4} />
          <div>
            <h3>{step.title}</h3>
            <p class="muted small">{step.text}</p>
          </div>
        </div>{/each}
    </div>
  </div>
</section>
{#if data.popular.length || data.popularError}
  <section class="collection wrap">
    <div class="spread ruling"><h2 class="section-title">Gaun populer</h2></div>
    {#if data.popularError}<p class="notice error">
        {data.popularError}
      </p>{:else}<div class="grid lookbook">
        {#each data.popular as item (item.dressId)}{#if item.dress}<DressCard
              dress={item.dress}
            />{/if}{/each}
      </div>{/if}
  </section>{/if}

<style>
  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.06fr);
    align-items: center;
    gap: clamp(2rem, 6vw, 8rem);
    padding-block: clamp(1.2rem, 3.6vw, 4.5rem) 2.7rem;
    max-width: 1500px;
  }
  .intro {
    padding-block: 1.5rem 2rem;
  }
  .intro .eyebrow {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .intro .eyebrow span {
    display: block;
    width: 31px;
    height: 1px;
    background: var(--wine);
  }
  h1 {
    font: 600 clamp(4.25rem, 7.45vw, 8rem)/0.83 var(--serif);
    letter-spacing: -0.063em;
    margin: 1.4rem 0 1.55rem;
    color: #2b2422;
  }
  h1 em {
    color: var(--wine);
    font-weight: 560;
    white-space: nowrap;
  }
  .actions {
    margin-top: 1.65rem;
  }
  .actions .button {
    min-height: 47px;
    padding-inline: 1.02rem;
  }
  .hero-photo {
    position: relative;
    margin: 0;
    aspect-ratio: 1.14;
    overflow: hidden;
    background: #e7d9ca;
  }
  .hero-photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 50% 24%;
  }
  .collection {
    padding-block: 2.25rem 3.4rem;
  }
  .ruling {
    border-top: 1px solid var(--line);
    padding-top: 1.6rem;
    margin-bottom: 1.4rem;
  }
  .ruling .eyebrow {
    margin-bottom: 0.3rem;
  }
  .lookbook {
    grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .lookbook.single {
    grid-template-columns: minmax(0, 360px) minmax(0, 1fr);
    align-items: center;
  }
  .single-notes {
    padding: clamp(1rem, 4.5vw, 4.7rem);
  }
  .how {
    background: #f1e8e0;
    padding-block: 3.25rem;
  }
  .how-grid {
    display: grid;
    grid-template-columns: 1fr 1.15fr;
    gap: clamp(1.3rem, 4vw, 5rem);
  }
  .how-grid .text-link {
    margin-top: 1rem;
  }
  .step {
    display: flex;
    align-items: center;
    gap: 1rem;
    border-top: 1px solid #d9cbbf;
    padding: 1rem 0;
  }
  .step:last-child {
    border-bottom: 1px solid #d9cbbf;
  }
  .step :global(svg) {
    color: var(--wine);
  }
  .step h3 {
    font: 650 1.65rem var(--serif);
  }
  @media (max-width: 1000px) {
    .hero {
      gap: 2rem;
    }
    h1 {
      font-size: clamp(3.4rem, 7.4vw, 6rem);
    }
    .hero-photo {
      aspect-ratio: 1;
    }
  }
  @media (max-width: 680px) {
    .hero {
      grid-template-columns: 1fr;
      padding-block: 1.3rem 1.5rem;
      gap: 0.6rem;
    }
    .intro {
      padding-block: 0.75rem 1rem;
    }
    h1 {
      font-size: clamp(3.6rem, 11.5vw, 5rem);
      margin: 1.15rem 0;
    }
    .hero-photo {
      aspect-ratio: 1.12;
    }
    .actions {
      margin-top: 1.1rem;
    }
    .lookbook {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .lookbook.single {
      grid-template-columns: 1fr;
    }
    .single-notes {
      padding: 0;
    }
    .how-grid {
      grid-template-columns: 1fr;
    }
    .collection {
      padding-block: 1.2rem 2rem;
    }
  }
</style>
