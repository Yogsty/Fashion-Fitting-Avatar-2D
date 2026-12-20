<script lang="ts">
  import { request, message } from "./http";
  let {
    dressId,
    contextKey,
    recommendationBatchId,
    measurementId,
  }: {
    dressId: number;
    contextKey: string;
    recommendationBatchId?: string;
    measurementId?: number;
  } = $props();
  let visual = $state(""),
    relevance = $state(""),
    interest = $state(""),
    busy = $state(false),
    result = $state("");
  async function save(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    try {
      await request("/feedback", {
        method: "POST",
        body: {
          dressId,
          contextKey,
          recommendationBatchId,
          measurementId,
          visual: visual ? Number(visual) : undefined,
          relevance: relevance ? Number(relevance) : undefined,
          interest: interest ? Number(interest) : undefined,
        },
      });
      result = "Terima kasih, penilaian tersimpan.";
    } catch (e) {
      result = message(e);
    } finally {
      busy = false;
    }
  }
</script>

<details class="outlined">
  <summary>Beri penilaian (opsional)</summary>
  <form class="stack" onsubmit={save}>
    <label class="field"
      >Tampilan fitting<select bind:value={visual}
        ><option value="">Pilih</option><option value="1">Kurang sesuai</option
        ><option value="2">Cukup sesuai</option><option value="3"
          >Sangat sesuai</option
        ></select
      ></label
    >{#if recommendationBatchId}<label class="field"
        >Rekomendasi<select bind:value={relevance}
          ><option value="">Pilih</option><option value="1"
            >Tidak relevan</option
          ><option value="2">Cukup relevan</option><option value="3"
            >Sangat relevan</option
          ></select
        ></label
      >{/if}<label class="field"
      >Ketertarikan<select bind:value={interest}
        ><option value="">Pilih</option><option value="1">Tidak tertarik</option
        ><option value="2">Mungkin tertarik</option><option value="3"
          >Tertarik</option
        ></select
      ></label
    ><button
      class="button"
      disabled={busy || !(visual || relevance || interest)}
      >Kirim penilaian</button
    >{#if result}<p role="status">{result}</p>{/if}
  </form>
</details>
