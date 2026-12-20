<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import { Minus, Plus, RotateCcw } from "@lucide/svelte";
  import { request, message } from "./http";
  import { align, pointerAnchor } from "./geometry";
  import { anchorNames, anchorLabels } from "./types";
  import type { RegionalAnchor } from "./types";
  import type {
    Anchor,
    Anchors,
    AnchorRecord,
    Avatar,
    Body,
    DressImage,
    Fitting,
    Measurement,
    Point,
  } from "./types";
  import AvatarStage from "./AvatarStage.svelte";
  let {
    dressId,
    image,
    current,
    measurements,
    onDirty,
  }: {
    dressId: number;
    image: DressImage;
    current: AnchorRecord | null;
    measurements: Measurement[];
    onDirty: (dirty: boolean) => void;
  } = $props();
  const regional = [
    "bustLeft",
    "bustRight",
    "waistLeft",
    "waistRight",
    "hipLeft",
    "hipRight",
  ] as const;
  const allAnchors = [...anchorNames, ...regional];
  const groups = [
    { label: "Titik utama", names: [...anchorNames] },
    { label: "Kontur dada", names: ["bustLeft", "bustRight"] as const },
    { label: "Kontur pinggang", names: ["waistLeft", "waistRight"] as const },
    { label: "Kontur pinggul", names: ["hipLeft", "hipRight"] as const },
  ];
  const labels = {
    ...anchorLabels,
    bustLeft: "Dada kiri",
    bustRight: "Dada kanan",
    waistLeft: "Pinggang kiri",
    waistRight: "Pinggang kanan",
    hipLeft: "Pinggul kiri",
    hipRight: "Pinggul kanan",
  };
  let points = $state<Partial<Anchors>>({});
  let baseline = $state<Partial<Anchors>>({});
  let loadedId = $state(0);
  let chosen = $state<Anchor | RegionalAnchor>("neck"),
    zoom = $state(1),
    drag = $state<Anchor | RegionalAnchor | null>(null),
    dragPointer = -1;
  let busy = $state(false),
    failure = $state(""),
    success = $state(""),
    avatar = $state<Avatar | null>(null),
    previewBusy = $state(false);
  let art: HTMLDivElement;
  let candidate = $derived.by(() => {
    if (!avatar || !anchorNames.every((name) => points[name])) return null;
    const data: Fitting = {
      dressId,
      image,
      measurements,
      anchorPoints: points as Anchors,
      fittingReady: true,
      coordinateSystem: "normalized",
      schemaVersion: 1,
    };
    try {
      align(avatar, data.anchorPoints, image.width, image.height);
      return data;
    } catch {
      return null;
    }
  });
  $effect(() => {
    if (loadedId === image.id) return;
    loadedId = image.id;
    baseline =
      current?.dressImageId === image.id
        ? structuredClone(current.anchorPoints)
        : {};
    points = structuredClone($state.snapshot(baseline));
    chosen = "neck";
  });
  $effect(() => {
    onDirty(JSON.stringify(points) !== JSON.stringify(baseline));
  });
  function set(name: Anchor | RegionalAnchor, point: Point) {
    points = { ...points, [name]: point };
    success = "";
  }
  function position(event: PointerEvent | MouseEvent) {
    return pointerAnchor(
      [event.clientX, event.clientY],
      art.getBoundingClientRect(),
    );
  }
  function place(event: MouseEvent) {
    if (event.detail === 0) return;
    set(chosen, position(event));
  }
  function begin(event: PointerEvent, name: Anchor | RegionalAnchor) {
    if (event.button !== 0) return;
    drag = name;
    dragPointer = event.pointerId;
    chosen = name;
    (event.currentTarget as HTMLButtonElement).setPointerCapture(
      event.pointerId,
    );
  }
  function move(event: PointerEvent) {
    if (drag && event.pointerId === dragPointer) set(drag, position(event));
  }
  function end(event: PointerEvent) {
    if (event.pointerId === dragPointer) {
      drag = null;
      dragPointer = -1;
    }
  }
  function adjust(name: Anchor | RegionalAnchor, axis: 0 | 1, value: number) {
    if (!Number.isFinite(value)) return;
    const source = points[name] ?? [0.5, 0.5];
    const next: Point = [source[0], source[1]];
    next[axis] = Math.min(1, Math.max(0, value));
    set(name, next);
  }
  function reset() {
    points = structuredClone($state.snapshot(baseline));
    success = "";
    failure = "";
  }
  async function preview(body: Body) {
    previewBusy = true;
    failure = "";
    try {
      avatar = (
        await request<Avatar>("/avatar/preview", { method: "POST", body })
      ).data;
    } catch (error) {
      failure = message(error);
    } finally {
      previewBusy = false;
    }
  }
  async function save() {
    failure = "";
    success = "";
    if (!anchorNames.every((name) => points[name])) {
      failure = "Tempatkan ketujuh anchor sebelum menyimpan.";
      return;
    }
    busy = true;
    try {
      const result = await request<AnchorRecord>(
        "/admin/dresses/" + dressId + "/anchors",
        {
          method: "PUT",
          body: {
            dressImageId: image.id,
            coordinateSystem: "normalized",
            schemaVersion: 1,
            anchorPoints: points,
          },
          auth: true,
        },
      );
      baseline = structuredClone(result.data.anchorPoints);
      points = structuredClone(result.data.anchorPoints);
      success = "Anchor disimpan untuk aset fitting aktif.";
      await refreshAll();
    } catch (error) {
      failure = message(error);
    } finally {
      busy = false;
    }
  }
</script>

<section class="stack">
  <div class="spread">
    <div>
      <h2 class="small-title">Pengaturan Anchor</h2>
      <p class="small muted">
        {image.width} × {image.height} piksel · Koordinat ternormalisasi
      </p>
    </div>
    <div class="flow">
      <button
        class="icon-button"
        aria-label="Perkecil editor"
        disabled={zoom <= 1}
        onclick={() => (zoom = Math.max(1, zoom - 0.25))}
        ><Minus size={17} /></button
      ><button
        class="button"
        onclick={() => (zoom = 1)}
        aria-label="Reset zoom editor">{Math.round(zoom * 100)}%</button
      ><button
        class="icon-button"
        aria-label="Perbesar editor"
        disabled={zoom >= 2.5}
        onclick={() => (zoom = Math.min(2.5, zoom + 0.25))}
        ><Plus size={17} /></button
      >
    </div>
  </div>
  <p class="small muted">
    Pilih anchor lalu klik pada aset. Geser marker atau masukkan X dan Y untuk
    penempatan presisi.
  </p>
  <p class="small muted">
    {regional.filter((name) => points[name]).length}/6 titik kontur ditempatkan.
  </p>
  <p class="small muted">
    Tujuh titik utama wajib. Lengkapi pasangan sisi dada, pinggang, dan pinggul
    untuk deformasi regional. Aset lama memakai penyelarasan dasar.
  </p>
  <div class="editor-grid">
    <div class="editor checker">
      <div
        bind:this={art}
        class="art"
        style:width={zoom * 100 + "%"}
        style:aspect-ratio={image.width + " / " + image.height}
      >
        <img
          src={image.imageUrl}
          alt="Aset gaun yang akan diatur anchor-nya"
          draggable="false"
        />
        <svg
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"
          >{#each ["bust", "waist", "hip"] as key (key)}{#if points[key as Anchor]}<line
                x1="0"
                x2="1"
                y1={points[key as Anchor]![1]}
                y2={points[key as Anchor]![1]}
                stroke="#782c47"
                stroke-width="0.002"
              />{/if}{/each}</svg
        >
        <button
          class="place"
          aria-label={"Tempatkan " +
            labels[chosen] +
            " dengan pointer. Gunakan kolom koordinat untuk keyboard."}
          onclick={place}
        ></button>
        {#each allAnchors as name (name)}
          {@const point = points[name]}
          {#if point}<button
              class="marker"
              class:selected={chosen === name}
              type="button"
              aria-label={labels[name] + " marker"}
              title={labels[name]}
              style:left={point[0] * 100 + "%"}
              style:top={point[1] * 100 + "%"}
              onpointerdown={(event) => begin(event, name)}
              onpointermove={move}
              onpointerup={end}
              onpointercancel={end}
              onclick={() => (chosen = name)}><span></span></button
            >{/if}
        {/each}
      </div>
    </div>
    <div class="outlined stack">
      <label class="field"
        >Jenis anchor<select bind:value={chosen}
          >{#each groups as group (group.label)}<optgroup label={group.label}
              >{#each group.names as name (name)}<option value={name}
                  >{labels[name]}</option
                >{/each}</optgroup
            >{/each}</select
        ></label
      >
      <div class="form-grid">
        <label class="field"
          >X (0–1)<input
            type="number"
            min="0"
            max="1"
            step=".001"
            value={points[chosen]?.[0] ?? ""}
            onchange={(event) =>
              adjust(chosen, 0, event.currentTarget.valueAsNumber)}
          /></label
        >
        <label class="field"
          >Y (0–1)<input
            type="number"
            min="0"
            max="1"
            step=".001"
            value={points[chosen]?.[1] ?? ""}
            onchange={(event) =>
              adjust(chosen, 1, event.currentTarget.valueAsNumber)}
          /></label
        >
      </div>
      <ol class="stack anchors">
        {#each allAnchors as name (name)}<li>
            <button
              class="text-link"
              class:current={name === chosen}
              onclick={() => (chosen = name)}>{labels[name]}</button
            ><small
              >{points[name]?.map((value) => value.toFixed(3)).join(", ") ??
                "Belum ditempatkan"}</small
            >
          </li>{/each}
      </ol>
      <div class="flow">
        <button class="button" onclick={reset}
          ><RotateCcw size={16} /> Reset perubahan</button
        ><button
          class="button"
          onclick={() => {
            points = {};
            success = "";
          }}>Kosongkan</button
        ><button class="button primary" disabled={busy} onclick={save}
          >{busy ? "Menyimpan…" : "Simpan anchor"}</button
        >
      </div>
    </div>
  </div>
  {#if failure}<p class="notice error" role="alert">{failure}</p>{/if}
  {#if success}<p class="notice success" role="status">{success}</p>{/if}
  <div class="outlined stack">
    <div class="spread">
      <div>
        <h3 class="small-title">Pratinjau fitting</h3>
        <p class="small muted">Avatar pengujian menggunakan ukuran contoh.</p>
      </div>
      <div class="flow">
        <button
          class="button"
          disabled={previewBusy}
          onclick={() =>
            preview({
              heightCm: 166,
              weightKg: 60,
              bustCm: 90,
              waistCm: 72,
              hipCm: 98,
            })}>Proporsi contoh</button
        >
        <button
          class="button"
          disabled={previewBusy}
          onclick={() =>
            preview({
              heightCm: 174,
              weightKg: 68,
              bustCm: 99,
              waistCm: 79,
              hipCm: 104,
            })}>Proporsi alternatif</button
        >
      </div>
    </div>
    {#if avatar}<div class="avatar-frame">
        <AvatarStage
          {avatar}
          fitting={candidate}
          assetKey={candidate ? String(image.id) : ""}
          debug
        />
      </div>{:else}<p class="empty">
        Pilih proporsi untuk melihat penyelarasan gaun.
      </p>{/if}
  </div>
</section>

<style>
  .editor-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr);
    gap: 1rem;
    align-items: start;
  }
  .editor {
    max-height: 580px;
    overflow: auto;
    border: 1px solid var(--line);
  }
  .art {
    position: relative;
    min-width: 100%;
  }
  .art img {
    position: absolute;
    inset: 0;
    height: 100%;
    width: 100%;
    object-fit: fill;
    pointer-events: none;
  }
  .place {
    position: absolute;
    inset: 0;
    cursor: crosshair;
  }
  .marker {
    position: absolute;
    transform: translate(-50%, -50%);
    display: grid;
    place-items: center;
    min-width: 30px;
    min-height: 30px;
    touch-action: none;
    cursor: grab;
  }
  .marker span {
    width: 15px;
    height: 15px;
    background: #923050;
    border: 2px solid white;
    border-radius: 50%;
    box-shadow: 0 0 0 1px #782541;
  }
  .marker.selected span {
    background: #d99150;
    box-shadow: 0 0 0 2px #402425;
  }
  .anchors {
    list-style: none;
    gap: 0.3rem;
    padding: 0;
  }
  .anchors li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .anchors .current {
    text-decoration: underline;
  }
  .avatar-frame {
    height: 450px;
    background: #eee5dc;
    overflow: hidden;
    padding: 0.5rem;
  }
  @media (max-width: 720px) {
    .editor-grid {
      grid-template-columns: 1fr;
    }
    .editor {
      max-height: 490px;
    }
  }
</style>
