<script lang="ts">
  let {
    prompt,
    action,
    onClose,
  }: { prompt: string; action: () => Promise<void>; onClose: () => void } =
    $props();
  import { onMount } from "svelte";
  import { message } from "./http";
  let dialog: HTMLDialogElement;
  let busy = $state(false),
    failure = $state("");
  onMount(() => dialog.showModal());
  async function confirm() {
    busy = true;
    failure = "";
    try {
      await action();
      onClose();
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="confirm-title"
  oncancel={(e) => {
    e.preventDefault();
    if (!busy) onClose();
  }}
>
  <div class="dialog-inner">
    <h2 id="confirm-title" class="small-title">Konfirmasi tindakan</h2>
    <p>{prompt}</p>
    {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
    <div class="flow">
      <button class="button" disabled={busy} onclick={onClose}>Batal</button
      ><button class="button primary" disabled={busy} onclick={confirm}
        >{busy ? "Memproses…" : "Konfirmasi"}</button
      >
    </div>
  </div>
</dialog>
