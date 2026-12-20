<script lang="ts">
  import { readStrapContacts, type StrapContact } from "./garment-contact";
  import { shoulderCurves } from "./geometry";
  import { garmentMesh } from "./garment";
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
  let contacts = $state<StrapContact[]>([]);
  let contactReady = $state(false);
  let loadedKey = $state<string | null>(null);
  $effect(() => {
    const current = fitting;
    contacts = [];
    contactReady = false;
    loadedKey = null;
    let cancelled = false;
    if (current)
      readStrapContacts(current.image.imageUrl, current.anchorPoints)
        .then((value) => {
          if (!cancelled) {
            contacts = value;
            contactReady = true;
          }
        })
        .catch(() => {
          if (!cancelled) contactReady = true;
        });
    return () => {
      cancelled = true;
    };
  });
  $effect(() => {
    if (contactReady && loadedKey === assetKey) {
      const key = assetKey;
      requestAnimationFrame(() => requestAnimationFrame(() => onAsset?.(key)));
    }
  });
  let mesh = $derived(fitting ? garmentMesh(avatar, fitting, contacts) : []);
  let bounds = $derived(stageBounds(avatar, overlay));
  function loaded(key: string) {
    loadedKey = key;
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
    <path d={shape.torso} /><path d={shape.head} />
  </g>
  {#if fitting && overlay}
    <clipPath id={id + "-shoulder-contact"}>
      <path d={shape.torso} />
      <rect
        x={overlay.x - avatar.coordinateSystem.viewBox[2]}
        y={avatar.anchorPoints.shoulderLeft[1] + 8}
        width={overlay.width + 2 * avatar.coordinateSystem.viewBox[2]}
        height={overlay.height + avatar.coordinateSystem.viewBox[3]}
      />
    </clipPath>
    <g
      clip-path={mesh.length &&
      contacts.length &&
      !fitting.measurements.some((size) => (size.sleeveCm ?? 0) > 0)
        ? "url(#" + id + "-shoulder-contact)"
        : undefined}
    >
      {#key assetKey}
        {@const key = assetKey}
        {#if mesh.length}
          {#each mesh as triangle, index (index)}<clipPath
              id={id + "-mesh-" + index}
              ><polygon points={triangle.polygon} /></clipPath
            ><g clip-path={"url(#" + id + "-mesh-" + index + ")"}
              ><image
                href={fitting.image.imageUrl}
                width={fitting.image.width}
                height={fitting.image.height}
                transform={triangle.matrix}
                onload={() => {
                  if (index === 0) loaded(key);
                }}
                onerror={() => onFailure?.(key)}
              /></g
            >{/each}
        {:else}<image
            href={fitting.image.imageUrl}
            x={overlay.x}
            y={overlay.y}
            width={overlay.width}
            height={overlay.height}
            preserveAspectRatio="none"
            onload={() => loaded(key)}
            onerror={() => onFailure?.(key)}
          />
        {/if}
      {/key}
    </g>
  {/if}
  {#if fitting}{#each shape.limbs as limb (limb.arm)}<ellipse
        cx={limb.hand[0]}
        cy={limb.hand[1] + 3}
        rx={avatar.geometry.upperArmWidth * 0.32}
        ry={avatar.geometry.upperArmWidth * 0.45}
        fill={"url(#" + id + ")"}
      />{/each}{/if}
  {#if debug}
    {#each shoulderCurves(avatar) as curve, index (index)}<path
        d={"M" +
          curve[0].join(" ") +
          " Q" +
          curve[1].join(" ") +
          " " +
          curve[2].join(" ")}
        fill="none"
        stroke="#168a83"
        stroke-width="1.5"
      />{/each}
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
