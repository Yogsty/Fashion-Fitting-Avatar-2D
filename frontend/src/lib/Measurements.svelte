<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import { Plus, Pencil, Trash2 } from "@lucide/svelte";
  import type { Measurement } from "./types";
  import { message, request } from "./http";
  import { measurementSchema } from "./schemas";
  import Confirm from "./Confirm.svelte";
  let { dressId, items }: { dressId: number; items: Measurement[] } = $props();
  let dialog: HTMLDialogElement;
  let editing = $state<Measurement | null>(null),
    target = $state<Measurement | null>(null),
    busy = $state(false),
    failure = $state(""),
    success = $state("");
  const sizes = [
    { key: "bustCm", label: "Dada", required: true },
    { key: "waistCm", label: "Pinggang" },
    { key: "hipCm", label: "Pinggul" },
    { key: "lengthCm", label: "Panjang", required: true },
    { key: "shoulderCm", label: "Bahu" },
    { key: "sleeveCm", label: "Lengan" },
  ] as const;
  const dimensions = [
    { key: "bust", label: "Dada" },
    { key: "waist", label: "Pinggang" },
    { key: "hip", label: "Pinggul" },
  ] as const;
  const rangeFields = [
    { key: "minCm", label: "Minimum" },
    { key: "maxCm", label: "Maksimum" },
    { key: "easeCm", label: "Kelonggaran" },
    { key: "toleranceCm", label: "Toleransi" },
  ] as const;
  const root = $derived("/admin/dresses/" + dressId + "/measurements");
  function edit(item: Measurement | null) {
    editing = item;
    failure = "";
    dialog.showModal();
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    failure = "";
    const form = new FormData(e.currentTarget as HTMLFormElement);
    const read = (field: string) => {
      const value = String(form.get(field) ?? "").trim();
      return value ? Number(value) : null;
    };
    const range = (key: string) => {
      const values = rangeFields.map((field) => read(key + "." + field.key));
      return values.every((value) => value === null) && key !== "bust"
        ? null
        : Object.fromEntries(
            rangeFields.map((field, index) => [field.key, values[index]]),
          );
    };
    const valid = measurementSchema.safeParse({
      sizeLabel: form.get("sizeLabel"),
      ...Object.fromEntries(sizes.map((field) => [field.key, read(field.key)])),
      bodyFit: {
        bust: range("bust"),
        waist: range("waist"),
        hip: range("hip"),
      },
    });
    if (!valid.success) {
      const issue = valid.error.issues[0];
      failure =
        issue.code === "invalid_type"
          ? "Periksa ukuran fisik wajib dan isi semua kolom untuk setiap rentang yang dipakai."
          : issue.message;
      return;
    }
    busy = true;
    try {
      await request(root + (editing ? "/" + editing.id : ""), {
        method: editing ? "PATCH" : "POST",
        body: valid.data,
        auth: true,
      });
      dialog.close();
      success = "Variasi ukuran disimpan.";
      await refreshAll();
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
  async function remove() {
    if (!target) return;
    await request(root + "/" + target.id, { method: "DELETE", auth: true });
    success = "Variasi ukuran dihapus.";
    await refreshAll();
  }
</script>

<section class="stack">
  <div class="spread">
    <h2 class="small-title">Ukuran Gaun</h2>
    <button class="button primary" onclick={() => edit(null)}
      ><Plus size={17} /> Tambah ukuran</button
    >
  </div>
  <p class="small muted">
    Ukuran fisik adalah ukuran pakaian. Rentang tubuh menentukan kecocokan,
    kelonggaran, dan toleransi rekomendasi.
  </p>
  {#if success}<p class="notice success" role="status">{success}</p>{/if}
  {#if items.length}<div class="table-wrap">
      <table>
        <thead
          ><tr
            ><th>Label</th>{#each sizes as field (field.key)}<th
                >{field.label} (cm)</th
              >{/each}<th>Tindakan</th></tr
          ></thead
        ><tbody
          >{#each items as item (item.id)}<tr
              ><th scope="row">{item.sizeLabel}</th
              >{#each sizes as field (field.key)}<td
                  >{item[field.key] ?? "–"}</td
                >{/each}<td
                ><div class="flow">
                  <button
                    class="icon-button"
                    aria-label={"Ubah ukuran " + item.sizeLabel}
                    onclick={() => edit(item)}><Pencil size={16} /></button
                  ><button
                    class="icon-button"
                    aria-label={"Hapus ukuran " + item.sizeLabel}
                    onclick={() => (target = item)}><Trash2 size={16} /></button
                  >
                </div></td
              ></tr
            >{/each}</tbody
        >
      </table>
    </div>
  {:else}<p class="empty">Belum ada variasi ukuran gaun.</p>{/if}
</section>
<dialog bind:this={dialog} aria-labelledby="size-dialog">
  <div class="dialog-inner">
    <h2 id="size-dialog" class="small-title">
      {editing ? "Ubah variasi ukuran" : "Tambah variasi ukuran"}
    </h2>
    {#key editing?.id ?? "new"}<form class="stack" onsubmit={save} novalidate>
        <label class="field"
          >Label ukuran<input
            name="sizeLabel"
            maxlength="32"
            value={editing?.sizeLabel ?? ""}
            required
            placeholder="Contoh M"
          /></label
        >
        <fieldset class="form-grid">
          <legend class="eyebrow">Ukuran fisik pakaian</legend
          >{#each sizes as field (field.key)}<label class="field"
              >{field.label} pakaian (cm)<input
                name={field.key}
                type="number"
                inputmode="decimal"
                step="any"
                value={editing?.[field.key] ?? ""}
                required={"required" in field && field.required}
              /></label
            >{/each}
        </fieldset>
        {#each dimensions as dimension (dimension.key)}
          <fieldset class="form-grid">
            <legend class="eyebrow"
              >Rentang {dimension.label.toLowerCase()} tubuh {dimension.key ===
              "bust"
                ? ""
                : "(opsional)"}</legend
            >
            {#each rangeFields as field (field.key)}<label class="field"
                >{dimension.label} · {field.label} (cm)<input
                  type="number"
                  step="any"
                  name={dimension.key + "." + field.key}
                  value={editing?.bodyFit[dimension.key]?.[field.key] ?? ""}
                  required={dimension.key === "bust"}
                /></label
              >{/each}
          </fieldset>
        {/each}
        {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
        <div class="flow">
          <button
            class="button"
            type="button"
            disabled={busy}
            onclick={() => dialog.close()}>Batal</button
          ><button class="button primary" disabled={busy}
            >{busy ? "Menyimpan…" : "Simpan ukuran"}</button
          >
        </div>
      </form>{/key}
  </div>
</dialog>
{#if target}<Confirm
    prompt={"Hapus variasi ukuran " + target.sizeLabel + "?"}
    action={remove}
    onClose={() => (target = null)}
  />{/if}

<style>
  dialog {
    width: min(660px, calc(100% - 2rem));
    max-width: none;
  }
  fieldset legend {
    margin-bottom: 0.5rem;
  }
  td .flow {
    flex-wrap: nowrap;
  }
</style>
