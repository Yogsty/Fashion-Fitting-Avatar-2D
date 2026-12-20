import type { Anchors, Avatar, Point } from "./types";

export function shoulderCurves(avatar: Avatar) {
  const g = avatar.geometry;
  const y = avatar.anchorPoints.shoulderLeft[1];
  return [-1, 1].map(
    (side) =>
      [
        [g.centerX + side * (g.neckWidth / 2 + 1), y - 14],
        [g.centerX + (side * g.shoulderWidth) / 2, y - 11],
        [g.centerX + (side * g.shoulderWidth) / 2, y + 8],
      ] as Point[],
  );
}

export function shoulderContact(avatar: Avatar, x: number): Point {
  const curve = shoulderCurves(avatar)[x < avatar.geometry.centerX ? 0 : 1];
  const [a, b, c] = curve;
  const clamped = Math.min(
    Math.max(x, Math.min(a[0], c[0])),
    Math.max(a[0], c[0]),
  );
  // The quadratic has its control point at the outer shoulder's X coordinate.
  const t = 1 - Math.sqrt(Math.max(0, (clamped - c[0]) / (a[0] - c[0])));
  return [clamped, (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]];
}
export function align(
  avatar: Avatar,
  points: Anchors,
  width: number,
  height: number,
) {
  const a = avatar.anchorPoints;
  const dx = (points.shoulderRight[0] - points.shoulderLeft[0]) * width;
  const dy = (points.hip[1] - points.neck[1]) * height;
  const sx = (a.shoulderRight[0] - a.shoulderLeft[0]) / dx;
  const sy = (a.hip[1] - a.neck[1]) / dy;
  if (![sx, sy].every((n) => Number.isFinite(n) && n > 0))
    throw new Error("Anchor gaun belum dapat diselaraskan.");
  return {
    x: a.neck[0] - points.neck[0] * width * sx,
    y: a.neck[1] - points.neck[1] * height * sy,
    width: width * sx,
    height: height * sy,
    sx,
    sy,
  };
}
export function stageBounds(
  avatar: Avatar,
  overlay?: ReturnType<typeof align> | null,
) {
  const [x, y, w, h] = avatar.coordinateSystem.viewBox;
  if (!overlay) return [x, y, w, h].join(" ");
  const left = Math.min(x, overlay.x - 12),
    top = Math.min(y, overlay.y - 12);
  return [
    left,
    top,
    Math.max(x + w, overlay.x + overlay.width + 12) - left,
    Math.max(y + h, overlay.y + overlay.height + 12) - top,
  ].join(" ");
}
export function pointerAnchor(
  pointer: Point,
  box: { left: number; top: number; width: number; height: number },
): Point {
  const unit = (value: number) =>
    Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;
  return [
    unit((pointer[0] - box.left) / box.width),
    unit((pointer[1] - box.top) / box.height),
  ];
}
export function mannequin(a: Avatar) {
  const g = a.geometry,
    p = a.anchorPoints,
    x = g.centerX,
    neck = p.neck[1],
    sh = p.shoulderLeft[1],
    bust = p.bust[1],
    waist = p.waist[1],
    hip = p.hip[1];
  const nw = g.neckWidth / 2,
    sw = g.shoulderWidth / 2,
    bw = g.bustWidth / 2,
    ww = g.waistWidth / 2,
    hw = g.hipWidth / 2;
  const headH = neck - g.headTop - 9,
    headW = g.headWidth / 2;
  const [leftShoulder, rightShoulder] = shoulderCurves(a);
  const torso = [
    "M",
    x - nw,
    neck - 13,
    "L",
    x + nw,
    neck - 13,
    ...rightShoulder[0],
    "Q",
    ...rightShoulder[1],
    ...rightShoulder[2],
    "Q",
    x + bw + 1,
    bust - 14,
    x + bw,
    bust,
    "Q",
    x + ww,
    waist - 14,
    x + ww,
    waist,
    "Q",
    x + hw,
    hip - 16,
    x + hw,
    hip,
    "Q",
    x + hw,
    hip + 29,
    x,
    hip + 44,
    "Q",
    x - hw,
    hip + 29,
    x - hw,
    hip,
    "Q",
    x - hw,
    hip - 16,
    x - ww,
    waist,
    "Q",
    x - ww,
    waist - 14,
    x - bw,
    bust,
    "Q",
    x - bw - 1,
    bust - 14,
    ...leftShoulder[2],
    "Q",
    ...leftShoulder[1],
    ...leftShoulder[0],
    "Z",
  ].join(" ");
  const head = [
    "M",
    x - headW,
    g.headTop + headH * 0.36,
    "C",
    x - headW,
    g.headTop - 8,
    x + headW,
    g.headTop - 8,
    x + headW,
    g.headTop + headH * 0.36,
    "Q",
    x + headW,
    g.headTop + headH * 0.78,
    x + headW * 0.5,
    g.headTop + headH * 0.91,
    "Q",
    x,
    g.headTop + headH * 1.1,
    x - headW * 0.5,
    g.headTop + headH * 0.91,
    "Q",
    x - headW,
    g.headTop + headH * 0.78,
    x - headW,
    g.headTop + headH * 0.36,
    "Z",
  ].join(" ");
  const limbs = [-1, 1].map((sign) => {
    const [kx, ky] = sign === -1 ? p.kneeLeft : p.kneeRight;
    const [ax, ay] = sign === -1 ? p.ankleLeft : p.ankleRight;
    const start = x + sign * hw * 0.48,
      top = hip - 7,
      th = g.thighWidth / 2,
      kn = th * 0.62,
      an = th * 0.45,
      sx = x + sign * (sw - 7);
    const leg = [
      "M",
      start - th,
      top,
      "Q",
      kx - th * 0.75,
      ky - 45,
      kx - kn,
      ky,
      "Q",
      ax - an,
      ay - 46,
      ax - an,
      ay,
      "Q",
      ax - an * 1.7,
      ay + 17,
      ax,
      ay + 17,
      "Q",
      ax + an * 1.7,
      ay + 17,
      ax + an,
      ay,
      "Q",
      kx + kn,
      ky + 42,
      kx + kn,
      ky,
      "Q",
      start + th,
      top + 49,
      start + th,
      top,
      "Z",
    ].join(" ");
    const arm = [
      "M",
      sx,
      sh + 8,
      "Q",
      sx + sign * 16,
      sh + 50,
      sx + sign * 23,
      waist + 5,
      "Q",
      sx + sign * 27,
      hip + 12,
      sx + sign * 35,
      hip + 58,
    ].join(" ");
    return { leg, arm, hand: [sx + sign * 35, hip + 58] };
  });
  return { torso, head, limbs, foot: p.ankleLeft[1] + 17 };
}
