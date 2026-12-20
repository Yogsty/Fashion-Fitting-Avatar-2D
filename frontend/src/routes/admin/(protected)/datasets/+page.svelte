<script lang="ts">
  import { onMount } from "svelte";
  import { backend, request, message, query } from "#lib/http.ts";
  let items = $state<{ type: string; count: number }[]>([]),
    failure = $state(""),
    startDate = $state(""),
    endDate = $state("");
  const names: Record<string, string> = {
    catalog: "Katalog Gaun",
    activity: "Aktivitas dan Feedback",
    recommendations: "Hasil Rekomendasi",
  };
  let preview = $state<{
    columns: string[];
    rows: Record<string, unknown>[];
  } | null>(null);
  async function load() {
    try {
      items = (
        await request<typeof items>(
          "/admin/datasets" + query({ startDate, endDate }),
          { auth: true },
        )
      ).data;
      failure = "";
    } catch (e) {
      failure = message(e);
    }
  }
  async function inspect(type: string) {
    try {
      preview = (
        await request<NonNullable<typeof preview>>(
          "/admin/datasets/" +
            type +
            query(type === "catalog" ? {} : { startDate, endDate }),
          { auth: true },
        )
      ).data;
    } catch (e) {
      failure = message(e);
    }
  }
  async function download(type: string) {
    try {
      const response = await fetch(
        backend +
          "/admin/datasets/" +
          type +
          "/export" +
          query(type === "catalog" ? {} : { startDate, endDate }),
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Unduhan gagal");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "beauty-glam-" + type + ".csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      failure = "Dataset gagal diunduh. Periksa sesi admin dan periode.";
    }
  }
  onMount(() => {
    void load();
  });
</script>

<svelte:head><title>Dataset - Beauty Glam by Alviqa</title></svelte:head>
<section class="stack">
  <h1 class="section-title">Dataset</h1>
  <form
    class="flow outlined"
    onsubmit={(e) => {
      e.preventDefault();
      void load();
    }}
  >
    <label class="field"
      >Tanggal mulai<input type="date" bind:value={startDate} /></label
    ><label class="field"
      >Tanggal akhir<input type="date" bind:value={endDate} /></label
    ><button class="button">Terapkan periode</button>
  </form>
  {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
  {#each items as item (item.type)}<article class="outlined spread">
      <div>
        <h2 class="small-title">{names[item.type]}</h2>
        <p class="small muted">{item.count} record - Data database utama</p>
      </div>
      <div class="flow">
        <button class="button" onclick={() => inspect(item.type)}
          >Preview</button
        ><button class="button primary" onclick={() => download(item.type)}
          >Unduh CSV</button
        >
      </div>
    </article>{/each}
  {#if preview}<div class="table-wrap">
      <table>
        <thead
          ><tr
            >{#each preview.columns as column (column)}<th>{column}</th
              >{/each}</tr
          ></thead
        ><tbody
          >{#each preview.rows as row, index (index)}<tr
              >{#each preview.columns as column (column)}<td
                  >{typeof row[column] === "object"
                    ? JSON.stringify(row[column])
                    : String(row[column] ?? "")}</td
                >{/each}</tr
            >{/each}</tbody
        >
      </table>
    </div>{/if}
</section>
