import { expect, it } from "vitest";
import {
  align,
  mannequin,
  pointerAnchor,
  stageBounds,
} from "../src/lib/geometry";
import { bodySchema, measurementSchema } from "../src/lib/schemas";
import type { Anchors, Avatar } from "../src/lib/types";
const a: Avatar = {
  input: { heightCm: 166, weightKg: 59, bustCm: 90, waistCm: 72, hipCm: 98 },
  geometry: {
    centerX: 150,
    headTop: 45,
    headWidth: 60,
    bustWidth: 120,
    waistWidth: 88,
    hipWidth: 134,
    shoulderWidth: 130,
    neckWidth: 29,
    upperArmWidth: 27,
    thighWidth: 57,
  },
  coordinateSystem: { viewBox: [0, 0, 300, 700] },
  anchorPoints: {
    neck: [150, 125],
    shoulderLeft: [85, 150],
    shoulderRight: [215, 150],
    bust: [150, 206],
    waist: [150, 266],
    hip: [150, 325],
    kneeLeft: [122, 481],
    kneeRight: [178, 481],
    ankleLeft: [125, 620],
    ankleRight: [175, 620],
  },
  estimatedMeasurements: {},
  algorithmVersion: "avatar-1",
};
const garment: Anchors = {
  neck: [0.5, 0.1],
  shoulderLeft: [0.35, 0.15],
  shoulderRight: [0.65, 0.15],
  bust: [0.5, 0.24],
  waist: [0.5, 0.37],
  hip: [0.5, 0.5],
  hem: [0.5, 0.95],
};
it("maps shoulder, neck and hip distances using original asset pixels", () => {
  const result = align(a, garment, 1000, 1500);
  expect(result.x + 500 * result.sx).toBeCloseTo(150);
  expect(result.y + 150 * result.sy).toBeCloseTo(125);
  expect(result.y + 750 * result.sy).toBeCloseTo(325);
  expect(300 * result.sx).toBeCloseTo(130);
  expect(stageBounds(a, result).split(" ").map(Number)[2]).toBeGreaterThan(300);
  expect(() =>
    align(a, { ...garment, shoulderRight: garment.shoulderLeft }, 1000, 1500),
  ).toThrow();
});
it("keeps normalized anchor coordinates stable after zoom and offset", () => {
  expect(
    pointerAnchor([255, 270], { left: 105, top: 70, width: 600, height: 800 }),
  ).toEqual([0.25, 0.25]);
  expect(
    pointerAnchor([125, 200], { left: 50, top: 100, width: 300, height: 400 }),
  ).toEqual([0.25, 0.25]);
  expect(
    pointerAnchor([-50, 600], { left: 50, top: 100, width: 300, height: 400 }),
  ).toEqual([0, 1]);
});
it("changes torso geometry without stretching the head or limbs", () => {
  const changed = mannequin({
    ...a,
    geometry: { ...a.geometry, waistWidth: 103 },
  });
  const original = mannequin(a);
  expect(changed.torso).not.toBe(original.torso);
  expect(changed.head).toBe(original.head);
  expect(changed.limbs).toEqual(original.limbs);
  expect(changed.torso).not.toMatch(/NaN|Infinity/);
});
it("keeps optional sizes absent and validates garment ease", () => {
  expect(
    bodySchema.parse({ heightCm: 166, weightKg: 59, bustCm: 90 }).waistCm,
  ).toBeUndefined();
  expect(
    bodySchema.safeParse({ heightCm: 119, weightKg: 59, bustCm: 90 }).success,
  ).toBe(false);
  expect(
    measurementSchema.safeParse({
      sizeLabel: "M",
      bustCm: 94,
      waistCm: null,
      hipCm: null,
      lengthCm: 140,
      shoulderCm: null,
      sleeveCm: 0,
      bodyFit: {
        bust: { minCm: 90, maxCm: 96, easeCm: 3, toleranceCm: 2 },
        waist: null,
        hip: null,
      },
    }).success,
  ).toBe(false);
});
