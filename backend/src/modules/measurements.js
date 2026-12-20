// Geometric baseline, not a trained anthropometric regression.
export function resolveMeasurements(input) {
  const massScale = Math.sqrt((input.weightKg ?? 60) / 60);
  const heightScale = Math.sqrt(166 / (input.heightCm ?? 166));
  const base = massScale * heightScale;
  const limits = {
    bustCm: [45, 210, 90],
    waistCm: [40, 210, 74],
    hipCm: [45, 230, 98],
  };
  const effectiveMeasurements = {},
    measurementSources = {},
    estimatedMeasurements = {};
  for (const [key, [min, max, reference]] of Object.entries(limits)) {
    const actual = input[key] != null;
    const value = actual
      ? input[key]
      : Math.round(Math.min(max, Math.max(min, reference * base)) * 10) / 10;
    effectiveMeasurements[key] = value;
    measurementSources[key] = actual ? "actual" : "estimated";
    if (!actual) estimatedMeasurements[key] = value;
  }
  return {
    effectiveMeasurements,
    measurementSources,
    estimatedMeasurements,
    estimationVersion: "geometry-1",
  };
}
