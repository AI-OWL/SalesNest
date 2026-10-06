/**
 * Short continuation of an observed series.
 * The slope is a least-squares fit on the recent window. The band is the
 * mean absolute residual of that window. This restates the pace already in
 * the points. It is not a new business metric and it does not invent dollars.
 */

export type ForecastPoint = {
  label: string;
  actual: number | null;
  forecast: number | null;
  low: number | null;
  high: number | null;
};

export function projectSeries(
  values: number[],
  options?: {
    horizon?: number;
    window?: number;
    clamp?: [number, number];
    labels?: string[];
  },
): ForecastPoint[] {
  const clean = values.filter((value) => Number.isFinite(value));
  const labels = options?.labels ?? [];
  const observed: ForecastPoint[] = clean.map((value, index) => ({
    label: labels[index] ?? String(index + 1),
    actual: round1(value),
    forecast: null,
    low: null,
    high: null,
  }));
  if (clean.length < 2) return observed;

  const horizon = Math.max(1, options?.horizon ?? 3);
  const window = Math.min(Math.max(2, options?.window ?? 5), clean.length);
  const slice = clean.slice(-window);
  const fit = linearFit(slice);
  const band = meanAbsResidual(slice, fit);

  const last = observed[observed.length - 1];
  last.forecast = last.actual;
  last.low = last.actual;
  last.high = last.actual;

  for (let step = 1; step <= horizon; step += 1) {
    const y = clamp(fit.intercept + fit.slope * (window - 1 + step), options?.clamp);
    const low = clamp(y - band, options?.clamp);
    const high = clamp(y + band, options?.clamp);
    observed.push({
      label: `+${step}`,
      actual: null,
      forecast: y,
      low,
      high,
    });
  }
  return observed;
}

function linearFit(values: number[]): { slope: number; intercept: number } {
  const n = values.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function meanAbsResidual(values: number[], fit: { slope: number; intercept: number }): number {
  if (values.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < values.length; i += 1) {
    total += Math.abs(values[i] - (fit.intercept + fit.slope * i));
  }
  return total / values.length;
}

function clamp(value: number, bounds?: [number, number]): number {
  const next = bounds ? Math.min(bounds[1], Math.max(bounds[0], value)) : value;
  return round1(next);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
