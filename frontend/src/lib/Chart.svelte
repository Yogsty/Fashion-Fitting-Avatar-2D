<script lang="ts">
  import {
    Chart,
    LineController,
    LineElement,
    PointElement,
    CategoryScale,
    LinearScale,
    BarController,
    BarElement,
    Legend,
    Tooltip,
  } from "chart.js";
  import type { ChartConfiguration } from "chart.js";
  Chart.register(
    LineController,
    LineElement,
    PointElement,
    CategoryScale,
    LinearScale,
    BarController,
    BarElement,
    Legend,
    Tooltip,
  );
  let {
    kind,
    labels,
    series,
    title,
  }: {
    kind: "line" | "bar";
    labels: string[];
    series: { label: string; values: number[] }[];
    title: string;
  } = $props();
  let canvas: HTMLCanvasElement;
  $effect(() => {
    const type = kind;
    const colors = ["#65323d", "#826043"];
    const config: ChartConfiguration<"line" | "bar", number[], string> = {
      type,
      data: {
        labels,
        datasets: series.map((item, index) => ({
          label: item.label,
          data: item.values,
          borderColor: colors[index % 2],
          backgroundColor: colors[index % 2],
          tension: 0.22,
          borderWidth: 2,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: type === "bar" ? "y" : "x",
        animation: false,
        plugins: { legend: { display: series.length > 1, position: "bottom" } },
        scales: {
          x: {
            ticks: { precision: 0, autoSkip: true },
            grid: { display: type === "bar" },
            ...(type === "bar" && { beginAtZero: true }),
          },
          y: {
            ticks: { precision: 0 },
            grid: { display: type === "line" },
            ...(type === "line" && { beginAtZero: true }),
          },
        },
      },
    };
    const chart = new Chart(canvas, config);
    return () => chart.destroy();
  });
</script>

<figure class="chart" aria-label={title}>
  <canvas bind:this={canvas}>{title}</canvas>
</figure>

<style>
  .chart {
    height: 280px;
    position: relative;
    min-width: 0;
  }
</style>
