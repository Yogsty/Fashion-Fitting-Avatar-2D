<script lang="ts">
  import { resolve } from "$app/paths";

  import type { LayoutData } from "./$types";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import {
    ArrowUpRight,
    ChartNoAxesCombined,
    Grid2X2,
    LayoutDashboard,
    LogOut,
    Menu,
    Settings,
    Shirt,
    X,
  } from "@lucide/svelte";
  import { brand, message, request } from "#lib/http.ts";
  let {
    data,
    children,
  }: { data: LayoutData; children: import("svelte").Snippet } = $props();
  let menu = $state(false),
    busy = $state(false),
    failure = $state("");
  const links = [
    {
      href: "/admin",
      route: "/admin/(protected)",
      name: "Dashboard",
      icon: LayoutDashboard,
    },
    {
      href: "/admin/dresses",
      route: "/admin/(protected)/dresses",
      name: "Katalog Gaun",
      icon: Shirt,
    },
    {
      href: "/admin/categories",
      route: "/admin/(protected)/categories",
      name: "Kategori",
      icon: Grid2X2,
    },
    {
      href: "/admin/analytics",
      route: "/admin/(protected)/analytics",
      name: "Statistik",
      icon: ChartNoAxesCombined,
    },
    {
      href: "/admin/datasets", route: "/admin/(protected)/datasets", name: "Dataset", icon: Grid2X2,
    },
    {
      href: "/admin/settings",
      route: "/admin/(protected)/settings",
      name: "Pengaturan",
      icon: Settings,
    },
  ] as const;
  const active = (href: string) =>
    href === "/admin"
      ? page.url.pathname === href
      : page.url.pathname.startsWith(href);
  let current = $derived(
    links.find((link) => active(link.href))?.name ?? "Dashboard",
  );
  async function logout() {
    busy = true;
    failure = "";
    try {
      await request("/admin/auth/logout", { method: "POST", auth: true });
      await goto(resolve("/admin/login"), { refreshAll: true });
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
</script>

<a href="#main" class="button skip">Lewati ke konten</a>
<div class="admin-shell">
  <aside class:expanded={menu}>
    <div class="admin-brand">
      <a href={resolve("/admin/(protected)")} class="admin-wordmark"
        >{brand.name}<span>.</span></a
      >
      <p class="small muted">Pengelola atelier</p>
    </div>
    <nav id="admin-nav" aria-label="Navigasi admin">
      {#each links as link (link.href)}<a
          href={resolve(link.route)}
          aria-current={active(link.href) ? "page" : undefined}
          onclick={() => (menu = false)}
          ><link.icon size={19} strokeWidth={1.7} /> {link.name}</a
        >{/each}
    </nav>
    <div class="admin-bottom">
      <a class="text-link" href={resolve("/(site)")}
        >Lihat website <ArrowUpRight size={16} /></a
      ><button class="text-link" disabled={busy} onclick={logout}
        ><LogOut size={16} /> {busy ? "Keluar…" : "Keluar"}</button
      >
    </div>
  </aside>
  <div class="admin-main">
    <header>
      <div class="flow">
        <button
          class="icon-button toggle"
          aria-label={menu ? "Tutup menu" : "Buka menu"}
          aria-expanded={menu}
          aria-controls="admin-nav"
          onclick={() => (menu = !menu)}
          >{#if menu}<X size={18} />{:else}<Menu size={18} />{/if}</button
        >
        <p class="small muted">Admin / {current}</p>
      </div>
      <span class="small admin-name">{data.admin.name}</span>
    </header>
    {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
    <main id="main">{@render children()}</main>
  </div>
</div>

<style>
  .admin-shell {
    min-height: 100svh;
    display: grid;
    grid-template-columns: 222px minmax(0, 1fr);
  }
  aside {
    position: sticky;
    top: 0;
    align-self: start;
    min-height: 100svh;
    background: #f0e6de;
    padding: 1.35rem 1rem;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--line);
    gap: 1.5rem;
  }
  .admin-brand {
    padding: 0.4rem 0.65rem;
  }
  .admin-wordmark {
    font: 700 1.8rem/1 var(--serif);
    letter-spacing: -0.045em;
  }
  .admin-wordmark span {
    color: var(--wine);
  }
  .admin-brand p {
    margin-top: 0.35rem;
  }
  nav {
    display: grid;
    gap: 0.35rem;
  }
  nav a {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-height: 44px;
    font-size: 0.84rem;
    font-weight: 760;
    padding: 0.6rem 0.7rem;
    border: 1px solid transparent;
    color: #554843;
  }
  nav a[aria-current] {
    border-color: #e6d4d1;
    background: #faf0ed;
    color: var(--wine);
  }
  nav a:hover {
    background: var(--paper);
  }
  .admin-bottom {
    display: grid;
    gap: 1rem;
    margin-top: auto;
    padding: 0.25rem 0.7rem;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid var(--line);
    padding: 0.7rem clamp(1rem, 3vw, 2.5rem);
    min-height: 62px;
    background: var(--paper);
  }
  .admin-name {
    font-weight: 800;
  }
  .toggle {
    display: none;
  }
  main {
    padding: clamp(1rem, 3vw, 2.5rem);
    max-width: 1430px;
    margin: auto;
  }
  .admin-main {
    min-width: 0;
  }
  @media (max-width: 760px) {
    .admin-shell {
      grid-template-columns: 1fr;
    }
    aside {
      display: none;
      position: static;
      min-height: auto;
      border-bottom: 1px solid var(--line);
      border-right: 0;
      grid-row: 2;
      padding: 1rem;
    }
    aside.expanded {
      display: flex;
    }
    .admin-main {
      display: contents;
    }
    header {
      grid-row: 1;
    }
    .toggle {
      display: inline-flex;
    }
    main {
      width: 100%;
      min-width: 0;
    }
  }
</style>
