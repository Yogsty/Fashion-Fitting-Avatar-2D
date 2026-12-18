<script lang="ts">
  import { resolve } from "$app/paths";

  import type { PageData } from "./$types";
  import { goto } from "$app/navigation";
  import { z } from "zod";
  import { message, request } from "#lib/http.ts";
  let { data }: { data: PageData } = $props();
  let current = $state(""),
    next = $state(""),
    confirm = $state(""),
    busy = $state(false),
    failure = $state("");
  const schema = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128),
  });
  async function save(e: SubmitEvent) {
    e.preventDefault();
    failure = "";
    const parsed = schema.safeParse({
      currentPassword: current,
      newPassword: next,
    });
    if (!parsed.success || next !== confirm) {
      failure =
        "Isi kata sandi saat ini, gunakan minimal 12 karakter, dan cocokkan konfirmasi.";
      return;
    }
    busy = true;
    try {
      await request("/admin/auth/password", {
        method: "PATCH",
        body: parsed.data,
      });
      current = next = confirm = "";
      await goto(resolve("/admin/login"), { refreshAll: true });
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
  async function logout() {
    busy = true;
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

<svelte:head><title>Pengaturan Akun — Admin</title></svelte:head>
<section class="stack">
  <h1 class="section-title">Pengaturan Akun</h1>
  <div class="outlined spread">
    <div>
      <h2 class="small-title">{data.admin.name}</h2>
      <p class="muted">@{data.admin.username}</p>
    </div>
    <button class="button" disabled={busy} onclick={logout}>Keluar</button>
  </div>
  <form
    class="outlined stack"
    style:max-width="650px"
    onsubmit={save}
    novalidate
  >
    <h2 class="small-title">Ubah kata sandi</h2>
    <p class="small muted">
      Setelah menyimpan, Anda akan diminta masuk kembali.
    </p>
    <label class="field"
      >Kata sandi saat ini<input
        type="password"
        autocomplete="current-password"
        bind:value={current}
        required
        maxlength="128"
      /></label
    >
    <label class="field"
      >Kata sandi baru<input
        type="password"
        autocomplete="new-password"
        bind:value={next}
        minlength="12"
        maxlength="128"
        required
      /></label
    >
    <label class="field"
      >Konfirmasi kata sandi<input
        type="password"
        autocomplete="new-password"
        bind:value={confirm}
        required
        maxlength="128"
      /></label
    >
    {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
    <div>
      <button class="button primary" disabled={busy}
        >{busy ? "Memproses…" : "Simpan kata sandi"}</button
      >
    </div>
  </form>
</section>
