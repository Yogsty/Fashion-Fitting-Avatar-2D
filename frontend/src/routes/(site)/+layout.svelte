<script lang="ts">
  import { resolve } from "$app/paths";

  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ArrowUpRight, Menu, X } from "@lucide/svelte";
  import { brand } from "#lib/http.ts";
  let { children } = $props();
  let opened = $state(false),
    hydrated = $state(false);
  onMount(() => {
    hydrated = true;
  });
  const links = [
    { href: "/", route: "/(site)", label: "Beranda" },
    { href: "/catalog", route: "/(site)/catalog", label: "Koleksi" },
    { href: "/fitting", route: "/(site)/fitting", label: "Virtual Fitting" },
  ] as const;
</script>

<a class="button skip" href="#main">Lewati ke konten</a>
<header class="site-header">
  <div class="wrap bar">
    <a
      class="wordmark"
      href={resolve("/(site)")}
      aria-label={brand.name + " Beranda"}>{brand.name}<span>.</span></a
    >
    <button
      class="icon-button mobile"
      disabled={!hydrated}
      aria-label={opened ? "Tutup navigasi" : "Buka navigasi"}
      aria-expanded={opened}
      aria-controls="main-nav"
      onclick={() => (opened = !opened)}
      >{#if opened}<X size={20} />{:else}<Menu size={20} />{/if}</button
    >
    <nav id="main-nav" aria-label="Navigasi utama" class:opened>
      {#each links as link (link.href)}
        {@const active =
          link.href === "/"
            ? page.url.pathname === "/"
            : page.url.pathname.startsWith(link.href)}
        <a
          href={resolve(link.route)}
          aria-current={active ? "page" : undefined}
          onclick={() => (opened = false)}>{link.label}</a
        >
      {/each}
    </nav>
    <a class="button primary header-cta" href={resolve("/(site)/fitting")}
      >Mulai Fitting <ArrowUpRight size={16} /></a
    >
  </div>
</header>
<main id="main">{@render children()}</main>
<footer>
  <div class="wrap foot">
    <div>
      <a class="wordmark" href={resolve("/(site)")}
        >{brand.name}<span>.</span></a
      >
      <p class="small muted">Atelier fitting virtual.</p>
    </div>
    <nav aria-label="Navigasi footer">
      {#each links as item (item.href)}<a href={resolve(item.route)}
          >{item.label}</a
        >{/each}<a href={resolve("/(site)/privacy")}>Privasi</a><a
        href={resolve("/admin/(protected)")}>Admin</a
      >{#if brand.contact}<span>{brand.contact}</span>{/if}
    </nav>
    <small>© {new Date().getFullYear()} {brand.name}</small>
  </div>
</footer>

<style>
  .site-header {
    border-bottom: 1px solid var(--line);
    background: var(--cream);
  }
  .bar {
    min-height: 74px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 1.3rem;
  }
  .wordmark {
    font: 700 clamp(1.35rem, 2.6vw, 2.3rem) / 1 var(--serif);
    letter-spacing: -0.045em;
    justify-self: start;
  }
  .wordmark span {
    color: var(--wine);
  }
  .bar nav,
  .foot nav {
    display: flex;
    align-items: center;
    gap: clamp(1rem, 3vw, 3rem);
    font-size: 0.82rem;
    font-weight: 680;
  }
  .bar nav a {
    padding: 0.6rem 0.05rem;
    position: relative;
    color: var(--muted);
    white-space: nowrap;
  }
  .bar nav a[aria-current] {
    color: var(--wine);
  }
  .bar nav a[aria-current]::after {
    content: "";
    position: absolute;
    background: var(--wine);
    height: 1px;
    bottom: 2px;
    left: 0;
    right: 0;
  }
  .header-cta {
    justify-self: end;
  }
  .mobile {
    display: none;
  }
  footer {
    border-top: 1px solid var(--line);
    background: #f2e9e1;
  }
  .foot {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 2rem;
    align-items: center;
    padding-block: 2.3rem;
  }
  .foot p {
    margin-top: 0.35rem;
  }
  .foot nav {
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.6rem 1.4rem;
  }
  .foot small {
    color: var(--muted);
  }
  @media (max-width: 700px) {
    .bar {
      min-height: 65px;
      grid-template-columns: minmax(0, 1fr) auto auto;
      gap: 0.6rem;
    }
    .mobile {
      display: inline-flex;
      grid-column: 3;
      grid-row: 1;
    }
    .header-cta {
      grid-column: 2;
      grid-row: 1;
      font-size: 0.72rem;
      padding: 0.62rem;
    }
    .bar nav {
      display: none;
      grid-row: 2;
      grid-column: 1/-1;
      justify-content: space-between;
      padding-bottom: 0.8rem;
    }
    .bar nav.opened {
      display: flex;
    }
    .foot {
      grid-template-columns: 1fr;
      gap: 1rem;
    }
    .foot nav {
      justify-content: start;
    }
  }
</style>
