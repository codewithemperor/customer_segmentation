// Small statistics helpers used across the segmentation engine.
// Pure functions, no dependencies — easy to unit-reason about and reuse
// in preprocess.ts (IQR outliers), rfm.ts (means), and the upcoming
// kmeans.ts / metrics.ts modules.

/** Arithmetic mean. Returns 0 for an empty array. */
export function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

/** Population standard deviation. Returns 0 for empty / single-element input. */
export function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  let s = 0;
  for (const x of xs) s += (x - m) ** 2;
  return Math.sqrt(s / xs.length);
}

/** Minimum value (NaN-safe — ignores NaN entries). */
export function min(xs: number[]): number {
  if (xs.length === 0) return 0;
  let m = Infinity;
  for (const x of xs) if (!Number.isNaN(x) && x < m) m = x;
  return m === Infinity ? 0 : m;
}

/** Maximum value (NaN-safe — ignores NaN entries). */
export function max(xs: number[]): number {
  if (xs.length === 0) return 0;
  let m = -Infinity;
  for (const x of xs) if (!Number.isNaN(x) && x > m) m = x;
  return m === -Infinity ? 0 : m;
}

/**
 * Linear-interpolation percentile (p in [0, 100]).
 * Mirrors numpy.percentile's default ("linear") method.
 * Returns 0 for empty input.
 */
export function percentile(xs: number[], p: number): number {
  if (xs.length === 0) return 0;
  if (xs.length === 1) return xs[0];
  const sorted = [...xs].sort((a, b) => a - b);
  const rank = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return sorted[lo];
  const frac = rank - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}

/**
 * Interquartile range (Q3 − Q1) — used by the optional monetary-outlier
 * flag in the preprocessing pipeline.
 */
export function iqr(xs: number[]): number {
  return percentile(xs, 75) - percentile(xs, 25);
}

/**
 * log1p transform (ln(1 + x)) — handles the heavy right-skew in monetary
 * and frequency columns. Used by the K-Means preprocessing step.
 */
export function log1p(x: number): number {
  return Math.log(1 + x);
}

/**
 * Z-score standardization: (x - mean) / std.
 * Returns the input unchanged when std is 0 (constant column) to avoid NaN.
 */
export function zscore(xs: number[]): number[] {
  const m = mean(xs);
  const s = std(xs);
  if (s === 0) return xs.map(() => 0);
  return xs.map((x) => (x - m) / s);
}
