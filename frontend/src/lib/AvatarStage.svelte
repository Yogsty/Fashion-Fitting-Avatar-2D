<script lang="ts">
  import { align, mannequin, stageBounds } from "./geometry";
  import type { Avatar, Fitting } from "./types";
  let {
    avatar,
    fitting = null,
    zoom = 1,
    debug = false,
    assetKey = "",
    onAsset,
    onFailure,
  }: {
    avatar: Avatar;
    fitting?: Fitting | null;
    zoom?: number;
    debug?: boolean;
    assetKey?: string;
    onAsset?: (key: string) => void;
    onFailure?: (key: string) => void;
  } = $props();
  const id = $props.id();
  let shape = $derived(mannequin(avatar));
  let overlay = $derived(
    fitting
      ? align(
          avatar,
          fitting.anchorPoints,
          fitting.image.width,
          fitting.image.height,
        )
      : null,
  );
  let bounds = $derived(stageBounds(avatar, overlay));
  function loaded(key: string) {
    requestAnimationFrame(() => requestAnimationFrame(() => onAsset?.(key)));
  }
</script>

<svg
  data-avatar-stage
  xmlns="http://www.w3.org/2000/svg"
  viewBox={bounds}
  role="img"
  aria-label={fitting
    ? "Avatar 2D mengenakan gaun"
    : "Avatar 2D berdasarkan ukuran tubuh"}
  style:transform={"scale(" + zoom + ")"}
>
  <defs
    ><linearGradient {id} x1="0" y1="0" x2="100%" y2="25%"
      ><stop stop-color="#bea08b" /><stop
        offset=".47"
        stop-color="#efd6c1"
      /><stop offset="1" stop-color="#c7a18a" /></linearGradient
    ></defs
  >
  <ellipse
    cx={avatar.geometry.centerX}
    cy={shape.foot + 7}
    rx="67"
    ry="8"
    fill="#352d28"
    opacity=".12"
  />
  <g fill={"url(#" + id + ")"} stroke="#a78875" stroke-width="1">
    {#each shape.limbs as limb (limb.leg)}<path d={limb.leg} />{/each}
    {#each shape.limbs as limb (limb.arm)}<path
        d={limb.arm}
        fill="none"
        stroke={"url(#" + id + ")"}
        stroke-width={avatar.geometry.upperArmWidth}
        stroke-linecap="round"
      />{/each}
    <path d={shape.torso} fill="#bca99d" /><path d={shape.head} />
  </g>
  {#if fitting && overlay}
    {#key assetKey}
      {@const key = assetKey}
      <image
        href={fitting.image.imageUrl}
        x={overlay.x}
        y={overlay.y}
        width={overlay.width}
        height={overlay.height}
        preserveAspectRatio="none"
        onload={() => loaded(key)}
        onerror={() => onFailure?.(key)}
      />
    {/key}
  {/if}
  {#if debug}
    {#each Object.entries(avatar.anchorPoints) as [name, point] (name)}
      <circle cx={point[0]} cy={point[1]} r="3.5" fill="#782c47" /><text
        x={point[0] + 6}
        y={point[1] - 4}
        fill="#482035"
        font-size="9">{name}</text
      >
    {/each}
  {/if}
</svg>

<style>
  svg {
    height: 100%;
    width: 100%;
    overflow: visible;
    transform-origin: center;
    transition: transform 0.25s ease;
  }
</style>
