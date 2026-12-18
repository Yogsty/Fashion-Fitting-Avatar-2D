<script lang="ts">
  import { resolve } from "$app/paths";

  import { goto } from "$app/navigation";
  import { ArrowLeft, Eye, EyeOff, ArrowRight } from "@lucide/svelte";
  import { z } from "zod";
  import { brand, request, message, ApiError } from "#lib/http.ts";
  let username = $state(""),
    password = $state(""),
    busy = $state(false),
    visible = $state(false),
    failure = $state("");
  const schema = z.object({
    username: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_.-]{3,64}$/),
    password: z.string().min(1).max(128),
  });
  async function login(event: SubmitEvent) {
    event.preventDefault();
    failure = "";
    const valid = schema.safeParse({ username, password });
    if (!valid.success) {
      failure = "Isi username yang valid dan kata sandi admin.";
      return;
    }
    busy = true;
    try {
      await request("/admin/auth/login", { method: "POST", body: valid.data });
      password = "";
      await goto(resolve("/admin/(protected)"), { refreshAll: true });
    } catch (error) {
      failure =
        error instanceof ApiError && error.status === 401
          ? "Username atau kata sandi salah."
          : message(error);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>Masuk Admin — {brand.name}</title></svelte:head>
<main class="login">
  <section class="wrap form-side">
    <a class="text-link" href={resolve("/(site)")}
      ><ArrowLeft size={17} /> Kembali ke beranda</a
    >
    <div class="login-inner stack">
      <p class="eyebrow">{brand.name} Atelier</p>
      <h1 class="page-title">Masuk Admin</h1>
      <p class="lede">Kelola koleksi, ukuran, dan fitting dari satu tempat.</p>
      <form class="stack" onsubmit={login} novalidate>
        <label class="field"
          >Username<input
            name="username"
            autocomplete="username"
            bind:value={username}
            required
            maxlength="64"
          /></label
        >
        <div class="field">
          <label for="login-password">Kata sandi</label>
          <div class="password">
            <input
              id="login-password"
              name="password"
              type={visible ? "text" : "password"}
              autocomplete="current-password"
              bind:value={password}
              required
              maxlength="128"
            /><button
              class="icon-button"
              type="button"
              aria-label={visible
                ? "Sembunyikan kata sandi"
                : "Tampilkan kata sandi"}
              onclick={() => (visible = !visible)}
              >{#if visible}<EyeOff size={17} />{:else}<Eye
                  size={17}
                />{/if}</button
            >
          </div>
        </div>
        {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
        <button class="button primary" disabled={busy}
          >{busy ? "Memeriksa…" : "Masuk"} <ArrowRight size={17} /></button
        >
      </form>
    </div>
  </section>
  <div class="login-image">
    <img src="/images/editorial.webp" alt="" width="1122" height="1402" />
  </div>
</main>

<style>
  .login {
    min-height: 100svh;
    display: grid;
    grid-template-columns: 1fr 0.95fr;
  }
  .form-side {
    padding-block: 2rem;
    display: flex;
    flex-direction: column;
    gap: 2rem;
  }
  .login-inner {
    width: min(100%, 410px);
    margin: auto;
  }
  .login .page-title {
    font-size: clamp(3.2rem, 5.5vw, 5.5rem);
  }
  .login-image {
    min-height: 100%;
    background: var(--sand);
  }
  .login-image img {
    height: 100%;
    width: 100%;
    object-position: center 42%;
    object-fit: cover;
    max-height: 100svh;
  }
  .password {
    display: flex;
    gap: 0.5rem;
  }
  .password input {
    flex: 1;
    min-width: 0;
  }
  .login form {
    margin-top: 0.45rem;
  }
  @media (max-width: 760px) {
    .login {
      grid-template-columns: 1fr;
    }
    .login-image {
      display: none;
    }
    .form-side {
      min-height: 95svh;
    }
  }
</style>
