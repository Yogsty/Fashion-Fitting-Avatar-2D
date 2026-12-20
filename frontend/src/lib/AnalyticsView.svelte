<script lang="ts">
  import type { analytics } from "./admin";
  import Chart from "./Chart.svelte";
  let {
    data,
    detail = false,
  }: { data: Awaited<ReturnType<typeof analytics>>; detail?: boolean } =
    $props();
  let metrics = $derived([
    { name: "Total gaun", value: data.summary.dresses },
    { name: "Gaun aktif", value: data.summary.activeDresses },
    { name: "Siap fitting", value: data.summary.fittingReadyDresses },
    { name: "Sesi pengunjung baru", value: data.summary.uniqueSessions },
    {
      name: "Sesi menyelesaikan fitting",
      value: data.summary.uniqueCompletedSessions,
    },
  ]);
  const date = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
</script>

<div class="metrics">
  {#each metrics as item (item.name)}<div>
      <p>{item.name}</p>
      <strong>{item.value.toLocaleString("id-ID")}</strong>
    </div>{/each}
</div>
<div class="charts">
  <section class="outlined stack">
    <h2 class="small-title">Tren aktivitas fitting</h2>
    {#if data.trend.length}<Chart
        kind="line"
        labels={data.trend.map((item) => date.format(new Date(item.date)))}
        title="Tren fitting dimulai dan selesai"
        series={[
          { label: "Dimulai", values: data.trend.map((item) => item.started) },
          {
            label: "Selesai",
            values: data.trend.map((item) => item.completed),
          },
        ]}
      />
    {:else}<p class="empty">
        Belum ada aktivitas fitting pada periode ini.
      </p>{/if}
  </section>
  <section class="outlined stack">
    <h2 class="small-title">Gaun populer</h2>
    {#if data.popular.length}<Chart
        kind="bar"
        labels={data.popular.map(
          (item) => item.dress?.name ?? "Gaun " + item.dressId,
        )}
        title="Sesi selesai fitting unik per gaun"
        series={[
          {
            label: "Sesi unik",
            values: data.popular.map((item) => item.uniqueFittingSessions),
          },
        ]}
      />
    {:else}<p class="empty">
        Belum ada fitting yang selesai pada periode ini.
      </p>{/if}
  </section>
</div>
{#if detail && data.preferences}<section class="outlined stack">
    <h2 class="small-title">Preferensi pengunjung</h2>
    <p>
      Fitting selesai {data.preferences.completionRate === null
        ? "Belum ada data"
        : (data.preferences.completionRate * 100).toFixed(1) + "%"} - Rekomendasi
      dipilih {data.preferences.acceptanceRate === null
        ? "Belum ada data"
        : (data.preferences.acceptanceRate * 100).toFixed(1) + "%"}
    </p>
    <p class="small muted">
      Pemilihan dari hasil rekomendasi dibanding seluruh hasil yang ditampilkan
      pada periode ini.
    </p>
    {#each [{ label: "Kategori dipilih", values: data.preferences.categories }, { label: "Ukuran direkomendasikan", values: data.preferences.sizes }] as group (group.label)}<h3
      >
        {group.label}
      </h3>
      {#each Object.entries(group.values) as [name, count] (name)}<p>
          {name} - {count}
        </p>{/each}{/each}
    <h3>Penilaian pelanggan (nilai 1 / 2 / 3)</h3>
    {#each Object.entries(data.preferences.ratings) as [name, counts] (name)}<p>
        {name} - {counts.join(" / ")}
      </p>{/each}
  </section>{/if}
{#if detail}
  <section class="stack">
    <h2 class="small-title">Riwayat fitting harian</h2>
    {#if data.trend.length}<div class="table-wrap">
        <table>
          <thead
            ><tr
              ><th>Tanggal (UTC)</th><th>Dimulai</th><th>Selesai</th><th
                >Sesi selesai unik</th
              ></tr
            ></thead
          ><tbody
            >{#each data.trend as item (item.date)}<tr
                ><th scope="row">{item.date}</th><td>{item.started}</td><td
                  >{item.completed}</td
                ><td>{item.uniqueCompletedSessions}</td></tr
              >{/each}</tbody
          >
        </table>
      </div>
    {:else}<p class="empty">Belum ada data tren.</p>{/if}
  </section>
  <section class="stack">
    <h2 class="small-title">Distribusi rekomendasi</h2>
    {#if data.recommendations?.distribution.length}
      <div class="flow">
        <span class="chip"
          >{data.recommendations.totalBatches} permintaan dengan hasil</span
        ><span class="chip"
          >{data.recommendations.totalResults} hasil rekomendasi</span
        >
      </div>
      <div class="table-wrap">
        <table>
          <thead
            ><tr><th>Gaun</th><th>Frekuensi direkomendasikan</th></tr></thead
          ><tbody
            >{#each data.recommendations.distribution as item (item.dressId)}<tr
                ><th scope="row"
                  >{item.dress?.name ?? "Gaun " + item.dressId}</th
                ><td>{item.count}</td></tr
              >{/each}</tbody
          >
        </table>
      </div>
    {:else}<p class="empty">
        Belum ada hasil rekomendasi pada periode ini.
      </p>{/if}
  </section>
{/if}

<style>
  .metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 143px), 1fr));
    gap: 0.75rem;
  }
  .metrics > div {
    padding: 1rem;
    border: 1px solid var(--line);
    background: var(--paper);
  }
  .metrics p {
    color: var(--muted);
    font-size: 0.76rem;
    min-height: 2.2rem;
  }
  .metrics strong {
    font: 650 2.3rem var(--serif);
    color: var(--wine);
  }
  .charts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }
  @media (max-width: 900px) {
    .charts {
      grid-template-columns: 1fr;
    }
  }
</style>
