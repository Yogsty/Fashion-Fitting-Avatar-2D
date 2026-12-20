import type { StrapContact } from "./garment-contact";
import { shoulderContact } from "./geometry";
import { align } from "./geometry";
import type { Avatar, Fitting, Point } from "./types";
type Triangle = { polygon: string; matrix: string };
function matrix(s: Point[], t: Point[]) {
  const [p, q, r] = s,
    [u, v, w] = t;
  const det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
  if (Math.abs(det) < 0.001) throw new Error("Degenerate garment region");
  const a =
    ((v[0] - u[0]) * (r[1] - p[1]) - (w[0] - u[0]) * (q[1] - p[1])) / det;
  const c =
    ((w[0] - u[0]) * (q[0] - p[0]) - (v[0] - u[0]) * (r[0] - p[0])) / det;
  const b =
    ((v[1] - u[1]) * (r[1] - p[1]) - (w[1] - u[1]) * (q[1] - p[1])) / det;
  const d =
    ((w[1] - u[1]) * (q[0] - p[0]) - (v[1] - u[1]) * (r[0] - p[0])) / det;
  return `matrix(${a} ${b} ${c} ${d} ${u[0] - a * p[0] - c * p[1]} ${u[1] - b * p[0] - d * p[1]})`;
}
export function garmentMesh(
  avatar: Avatar,
  fitting: Fitting,
  contacts: StrapContact[] = [],
): Triangle[] {
  const p = fitting.anchorPoints,
    width = fitting.image.width,
    height = fitting.image.height;
  if (
    !p.bustLeft ||
    !p.bustRight ||
    !p.waistLeft ||
    !p.waistRight ||
    !p.hipLeft ||
    !p.hipRight
  )
    return [];
  const base = align(avatar, p, width, height);
  const silhouette = fitting.silhouette ?? "a_line";
  const follow =
    (
      {
        bodycon: 1,
        mermaid: 0.85,
        a_line: 0.55,
        ball_gown: 0.25,
        empire: 0.3,
        loose: 0.2,
      } as Record<string, number>
    )[silhouette] ?? 0.55;
  const rows: {
    y: number;
    cy: number;
    cx: number;
    sourceCenter: number;
    scale: number;
  }[] = [
    {
      y: 0,
      cy: base.y,
      cx: base.x + (width * base.sx) / 2,
      sourceCenter: width / 2,
      scale: base.sx,
    },
  ];
  rows.push({
    y: ((p.shoulderLeft[1] + p.shoulderRight[1]) * height) / 2,
    cy:
      (avatar.anchorPoints.shoulderLeft[1] +
        avatar.anchorPoints.shoulderRight[1]) /
      2,
    cx: avatar.geometry.centerX,
    sourceCenter: p.neck[0] * width,
    scale: base.sx,
  });
  for (const key of ["bust", "waist", "hip"] as const) {
    const left = p[`${key}Left`]!,
      right = p[`${key}Right`]!;
    const sourceWidth = (right[0] - left[0]) * width;
    const matching = fitting.measurements.find(
      (m) =>
        m.bodyFit[key] &&
        avatar.effectiveMeasurements[`${key}Cm`] <= m.bodyFit[key]!.maxCm,
    );
    const ease = matching?.bodyFit[key]?.easeCm ?? 0;
    const bodyWidth =
      avatar.geometry[`${key}Width`] *
      (1 + ease / Math.max(1, avatar.effectiveMeasurements[`${key}Cm`]));
    const baselineWidth = sourceWidth * base.sx;
    // Preserve silhouette fullness while following local torso proportions.
    const desired =
      baselineWidth * (1 - follow) +
      Math.max(bodyWidth * 1.04, bodyWidth) * follow;
    const scale = Math.min(
      base.sx * 1.8,
      Math.max(base.sx * 0.55, desired / sourceWidth),
    );
    rows.push({
      y: p[key][1] * height,
      cy: avatar.anchorPoints[key][1],
      cx: avatar.anchorPoints[key][0],
      sourceCenter: p[key][0] * width,
      scale,
    });
  }
  rows.push({
    y: height,
    cy: base.y + height * base.sy,
    cx: base.x + (width * base.sx) / 2,
    sourceCenter: width / 2,
    scale: base.sx,
  });
  const smoothRows: typeof rows = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i],
      b = rows[i + 1];
    for (let n = 0; n < 6; n++) {
      const t = n / 6,
        e = t * t * (3 - 2 * t);
      smoothRows.push({
        y: a.y + (b.y - a.y) * t,
        cy: a.cy + (b.cy - a.cy) * t,
        cx: a.cx + (b.cx - a.cx) * e,
        sourceCenter: a.sourceCenter + (b.sourceCenter - a.sourceCenter) * t,
        scale: a.scale + (b.scale - a.scale) * e,
      });
    }
  }
  smoothRows.push(rows[rows.length - 1]);
  rows.splice(0, rows.length, ...smoothRows);
  const pointAt = (x: number, y: number): Point => {
    const index = Math.max(0, rows.findIndex((row) => row.y >= y) - 1);
    const a = rows[index],
      b = rows[Math.min(index + 1, rows.length - 1)];
    const t = Math.max(0, Math.min(1, (y - a.y) / Math.max(0.001, b.y - a.y)));
    const ax = a.cx + (x - a.sourceCenter) * a.scale;
    const bx = b.cx + (x - b.sourceCenter) * b.scale;
    return [ax + (bx - ax) * t, a.cy + (b.cy - a.cy) * t];
  };
  const knots = contacts
    .flatMap((contact) => contact.tops)
    .map(([nx, ny]) => {
      const x = nx * width,
        y = ny * height,
        original = pointAt(x, y);
      const surface = shoulderContact(avatar, original[0]);
      const maxShift = Math.max(
        0,
        (avatar.anchorPoints.bust[1] - original[1]) * 0.4,
      );
      return {
        x,
        y,
        dy: Math.max(-maxShift, Math.min(maxShift, surface[1] - original[1])),
      };
    });
  if (knots.length)
    knots.push(
      { x: 0, y: 0, dy: 0 },
      { x: p.neck[0] * width, y: 0, dy: 0 },
      { x: width, y: 0, dy: 0 },
    );
  knots.sort((a, b) => a.x - b.x);
  const contactPoint = (x: number, y: number, original: Point): Point => {
    if (!knots.length || y >= p.bust[1] * height) return original;
    const right = Math.max(
      1,
      knots.findIndex((knot) => knot.x >= x),
    );
    const a = knots[right - 1],
      b = knots[right];
    const t = Math.min(1, Math.max(0, (x - a.x) / Math.max(0.001, b.x - a.x)));
    const top = a.y + (b.y - a.y) * t;
    const progress = Math.min(
      1,
      Math.max(0, (y - top) / (p.bust[1] * height - top)),
    );
    const influence = 1 - progress * progress * (3 - 2 * progress);
    return [original[0], original[1] + (a.dy + (b.dy - a.dy) * t) * influence];
  };
  const triangles: Triangle[] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i],
      b = rows[i + 1];
    const columns =
      a.y < p.bust[1] * height && knots.length
        ? [...new Set(knots.map((knot) => knot.x))]
        : [0, width];
    for (let column = 0; column < columns.length - 1; column++) {
      const left = columns[column],
        right = columns[column + 1];
      const source: Point[] = [
        [left, a.y],
        [right, a.y],
        [right, b.y],
        [left, b.y],
      ];
      const target: Point[] = source.map(([x, y]) =>
        contactPoint(x, y, pointAt(x, y)),
      );
      for (const indices of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        const s = indices.map((n) => source[n]),
          t = indices.map((n) => target[n]);
        // Expand each clip edge slightly to cover raster antialias seams.
        const lengths = t.map((_, i) =>
          Math.hypot(
            t[(i + 1) % 3][0] - t[(i + 2) % 3][0],
            t[(i + 1) % 3][1] - t[(i + 2) % 3][1],
          ),
        );
        const perimeter = lengths.reduce((a, b) => a + b, 0);
        const center: Point = [
          t.reduce((sum, p, i) => sum + p[0] * lengths[i], 0) / perimeter,
          t.reduce((sum, p, i) => sum + p[1] * lengths[i], 0) / perimeter,
        ];
        const area =
          Math.abs(
            (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) -
              (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]),
          ) / 2;
        const radius = (2 * area) / perimeter;
        const clip = t.map((p) => [
          center[0] + (p[0] - center[0]) * (1 + 0.35 / radius),
          center[1] + (p[1] - center[1]) * (1 + 0.35 / radius),
        ]);
        triangles.push({
          polygon: clip.map((v) => v.join(",")).join(" "),
          matrix: matrix(s, t),
        });
      }
    }
  }
  return triangles;
}
