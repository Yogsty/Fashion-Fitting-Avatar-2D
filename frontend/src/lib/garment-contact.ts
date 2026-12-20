import type { Anchors, Point } from "./types";

export type StrapContact = { left: number; right: number; tops: Point[] };
type Raster = { data: Uint8ClampedArray; width: number; height: number };
const rasters = new Map<string, Promise<Raster>>();

async function readRaster(url: string): Promise<Raster> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  const scale = Math.min(
    1,
    768 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Garment contact canvas unavailable");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return {
    data: context.getImageData(0, 0, canvas.width, canvas.height).data,
    width: canvas.width,
    height: canvas.height,
  };
}

export async function readStrapContacts(
  url: string,
  anchors: Anchors,
): Promise<StrapContact[]> {
  if (!rasters.has(url)) {
    if (rasters.size >= 12) rasters.delete(rasters.keys().next().value!);
    rasters.set(
      url,
      readRaster(url).catch((error) => {
        rasters.delete(url);
        throw error;
      }),
    );
  }
  const { data, width, height } = await rasters.get(url)!;
  const row = Math.round(
    ((anchors.shoulderLeft[1] + anchors.shoulderRight[1]) / 2) * height,
  );
  const opaque = (x: number, y: number) => data[(y * width + x) * 4 + 3] >= 128;
  const runs: [number, number][] = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    const visible = x < width && opaque(x, row);
    if (visible && start === -1) start = x;
    if (!visible && start !== -1) {
      if (x - start >= 3) runs.push([start, x - 1]);
      start = -1;
    }
  }
  const center = anchors.neck[0] * width;
  const left = runs.filter((run) => run[1] < center).at(-1);
  const right = runs.find((run) => run[0] > center);
  // A solid upper edge (strapless) has no pair of separated shoulder straps.
  if (!left || !right || row >= anchors.bust[1] * height) return [];
  return [left, right].map(([first, last]) => {
    const tops: Point[] = [];
    for (let step = 0; step <= 4; step++) {
      const x = Math.round(first + ((last - first) * step) / 4);
      let y = 0;
      while (y < row && !opaque(x, y)) y++;
      tops.push([x / width, y / height]);
    }
    return { left: first / width, right: last / width, tops };
  });
}
