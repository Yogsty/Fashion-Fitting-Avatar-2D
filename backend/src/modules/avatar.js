import { z } from "zod";
import { Router } from "express";
import { resolveMeasurements } from "./measurements.js";
import { ok } from "../http.js";
export const bodyFields = {
  bustCm: z.number().min(45).max(210).nullish(),
  waistCm: z.number().min(40).max(210).nullish(),
  hipCm: z.number().min(45).max(230).nullish(),
};
export const avatarInput = z.strictObject({
  ...bodyFields,
  heightCm: z.number().min(120).max(220),
  weightKg: z.number().min(30).max(250),
});
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const lerp = (a, b, t) => a + (b - a) * t;
export function avatarPreview(input) {
  const resolved = resolveMeasurements(input);
  const { heightCm, weightKg } = input;
  const { bustCm, waistCm, hipCm } = resolved.effectiveMeasurements;
  const t = (heightCm - 120) / 100;
  const depthRatio = lerp(
    0.62,
    0.78,
    clamp((weightKg / (heightCm / 100) ** 2 - 14) / 26, 0, 1),
  );
  // Ramanujan approximation for an elliptical cross-section with depth/width ratio r.
  const width = (circumference) => {
    const r = depthRatio;
    const perimeter =
      Math.PI * (3 * (1 + r) - Math.sqrt((3 + r) * (1 + 3 * r)));
    return clamp(
      (circumference * 2 * lerp(530, 660, t)) / (perimeter * heightCm),
      36,
      208,
    );
  };
  const bustWidth = width(bustCm);
  const waistWidth = width(waistCm);
  const hipWidth = width(hipCm);
  const shoulderWidth = clamp(bustWidth * 1.08, 65, 216);
  const headTop = lerp(72, 14, t);
  const ankleY = lerp(590, 660, t);
  const y = (short, tall) => lerp(headTop, ankleY, lerp(short, tall, t));
  return {
    input,
    algorithmVersion: "avatar-2",
    coordinateSystem: {
      viewBox: [0, 0, 300, 700],
      origin: "top-left",
      units: "svg-user-unit",
    },
    ...resolved,
    geometry: {
      centerX: 150,
      headTop,
      headWidth: lerp(54, 62, t),
      bustWidth,
      waistWidth,
      hipWidth,
      shoulderWidth,
      neckWidth: lerp(25, 32, t),
      upperArmWidth: lerp(22, 32, t),
      thighWidth: clamp(hipWidth * 0.42, 24, 78),
    },
    contour: [
      [y(0.28, 0.25), bustWidth],
      [y(0.39, 0.36), waistWidth],
      [y(0.5, 0.47), hipWidth],
    ],
    bodyContours: {
      left: [
        [150 - shoulderWidth / 2, y(0.19, 0.16)],
        [150 - bustWidth / 2, y(0.28, 0.25)],
        [150 - waistWidth / 2, y(0.39, 0.36)],
        [150 - hipWidth / 2, y(0.5, 0.47)],
      ],
      right: [
        [150 + shoulderWidth / 2, y(0.19, 0.16)],
        [150 + bustWidth / 2, y(0.28, 0.25)],
        [150 + waistWidth / 2, y(0.39, 0.36)],
        [150 + hipWidth / 2, y(0.5, 0.47)],
      ],
    },
    anchorPoints: {
      neck: [150, y(0.15, 0.12)],
      shoulderLeft: [150 - shoulderWidth / 2, y(0.19, 0.16)],
      shoulderRight: [150 + shoulderWidth / 2, y(0.19, 0.16)],
      bust: [150, y(0.28, 0.25)],
      waist: [150, y(0.39, 0.36)],
      hip: [150, y(0.5, 0.47)],
      kneeLeft: [150 - hipWidth * 0.22, y(0.76, 0.73)],
      kneeRight: [150 + hipWidth * 0.22, y(0.76, 0.73)],
      ankleLeft: [150 - hipWidth * 0.19, ankleY],
      ankleRight: [150 + hipWidth * 0.19, ankleY],
    },
  };
}
export const avatarRoutes = Router();
avatarRoutes.post("/preview", (req, res) => {
  ok(
    res,
    "Avatar parameters generated",
    avatarPreview(avatarInput.parse(req.body)),
  );
});
