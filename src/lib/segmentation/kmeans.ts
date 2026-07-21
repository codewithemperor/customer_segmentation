// K-Means clustering engine — Phase 4, F4.2.
//
// Pure TypeScript implementation with:
//   - log1p transform + z-score standardization (handles RFM skew)
//   - k-means++ initialization (deterministic given a seed)
//   - Lloyd's iteration (assign → update) with convergence + maxIter
//   - Empty-cluster repair (reinit centroid to the farthest point)
//   - Inertia (WCSS) + silhouette score
//
// No external ML libraries — transparent and educational.

import type { RfmRow, KmeansResult, KmeansLabel } from "./types";
import { log1p, zscore, mean, std } from "./stats";
import { silhouetteScore } from "./metrics";

/** Seeded PRNG (mulberry32) — deterministic across runs. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Squared Euclidean distance (avoids the sqrt for speed in the hot loop). */
function sqDist(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return s;
}

export interface KmeansOptions {
  k: number;
  seed?: number;
  maxIter?: number;
}

/**
 * Run K-Means on an RFM table.
 *
 * Steps:
 * 1. Transform: X[i] = [ z(log1p(R)), z(log1p(F)), z(log1p(M)) ]
 * 2. k-means++ init
 * 3. Lloyd's iteration until convergence or maxIter
 * 4. Compute inertia + silhouette
 *
 * @throws if k > N or k < 1.
 */
export function kmeans(rows: RfmRow[], opts: KmeansOptions): KmeansResult {
  const k = opts.k;
  const seed = opts.seed ?? 42;
  const maxIter = opts.maxIter ?? 100;
  const n = rows.length;

  if (k < 1) throw new Error("k must be >= 1");
  if (n < k) throw new Error(`Cannot cluster ${n} points into ${k} clusters`);
  if (n === 0) throw new Error("Cannot cluster an empty dataset");

  // ── Step 1: transform ──────────────────────────────────────────────────
  const rawR = rows.map((r) => r.recencyDays);
  const rawF = rows.map((r) => r.frequency);
  const rawM = rows.map((r) => r.monetary);
  const zR = zscore(rawR.map(log1p));
  const zF = zscore(rawF.map(log1p));
  const zM = zscore(rawM.map(log1p));
  const X: number[][] = zR.map((r, i) => [r, zF[i], zM[i]]);

  // ── Step 2: k-means++ initialization ───────────────────────────────────
  const rng = mulberry32(seed);
  let centroids = kmeansPlusPlus(X, k, rng);

  // ── Step 3: Lloyd's iteration ──────────────────────────────────────────
  let labels = new Array<number>(n).fill(-1);
  let iterations = 0;
  let converged = false;

  for (let iter = 0; iter < maxIter; iter++) {
    iterations++;

    // Assign step
    const newLabels = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      let minDist = Infinity;
      let minIdx = 0;
      for (let c = 0; c < k; c++) {
        const d = sqDist(X[i], centroids[c]);
        if (d < minDist) {
          minDist = d;
          minIdx = c;
        }
      }
      newLabels[i] = minIdx;
    }

    // Check convergence (no assignment changed)
    if (iter > 0) {
      let changed = false;
      for (let i = 0; i < n; i++) {
        if (newLabels[i] !== labels[i]) {
          changed = true;
          break;
        }
      }
      if (!changed) {
        converged = true;
        break;
      }
    }
    labels = newLabels;

    // Update step
    const newCentroids: number[][] = Array.from({ length: k }, () => [0, 0, 0]);
    const counts = new Array<number>(k).fill(0);
    for (let i = 0; i < n; i++) {
      const c = labels[i];
      counts[c]++;
      for (let d = 0; d < 3; d++) newCentroids[c][d] += X[i][d];
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) {
        // Empty cluster: reinit to the point farthest from its assigned centroid
        let maxDist = -1;
        let farIdx = 0;
        for (let i = 0; i < n; i++) {
          const d = sqDist(X[i], centroids[labels[i]]);
          if (d > maxDist) {
            maxDist = d;
            farIdx = i;
          }
        }
        newCentroids[c] = [...X[farIdx]];
      } else {
        for (let d = 0; d < 3; d++) newCentroids[c][d] /= counts[c];
      }
    }
    centroids = newCentroids;
  }

  // ── Step 4: compute metrics ────────────────────────────────────────────
  let inertia = 0;
  for (let i = 0; i < n; i++) {
    inertia += sqDist(X[i], centroids[labels[i]]);
  }

  const clusterSizes = new Array<number>(k).fill(0);
  for (const l of labels) clusterSizes[l]++;

  const silhouette = silhouetteScore(X, labels, k);

  const kmeansLabels: KmeansLabel[] = rows.map((row, i) => ({
    customerId: row.customerId,
    cluster: labels[i],
    recencyDays: row.recencyDays,
    frequency: row.frequency,
    monetary: row.monetary,
  }));

  // Sort labels by cluster then customerId for stable output.
  kmeansLabels.sort((a, b) =>
    a.cluster !== b.cluster
      ? a.cluster - b.cluster
      : a.customerId < b.customerId
        ? -1
        : a.customerId > b.customerId
          ? 1
          : 0
  );

  return {
    labels: kmeansLabels,
    centroids,
    iterations,
    inertia: round4(inertia),
    silhouette: round4(silhouette),
    clusterSizes,
    k,
    seed,
  };
}

/**
 * k-means++ initialization.
 *
 * 1. Pick the first centroid uniformly at random.
 * 2. For each remaining centroid, pick a point with probability
 *    proportional to its squared distance to the nearest existing centroid.
 *
 * This spreads initial centroids apart, giving better convergence than
 * pure random init.
 */
function kmeansPlusPlus(
  X: number[][],
  k: number,
  rng: () => number
): number[][] {
  const n = X.length;
  const centroids: number[][] = [];

  // 1. First centroid: uniform random
  const firstIdx = Math.floor(rng() * n);
  centroids.push([...X[firstIdx]]);

  // 2. Remaining centroids: D²-weighted sampling
  for (let c = 1; c < k; c++) {
    const minDists = new Array<number>(n);
    let total = 0;
    for (let i = 0; i < n; i++) {
      let minDist = Infinity;
      for (const cen of centroids) {
        const d = sqDist(X[i], cen);
        if (d < minDist) minDist = d;
      }
      minDists[i] = minDist;
      total += minDist;
    }

    if (total === 0) {
      // All points identical to existing centroids — pick random
      const idx = Math.floor(rng() * n);
      centroids.push([...X[idx]]);
      continue;
    }

    const r = rng() * total;
    let cum = 0;
    let chosen = n - 1;
    for (let i = 0; i < n; i++) {
      cum += minDists[i];
      if (cum >= r) {
        chosen = i;
        break;
      }
    }
    centroids.push([...X[chosen]]);
  }

  return centroids;
}

/**
 * Compute the per-dimension mean/std of the standardized feature matrix.
 * Useful for the UI to show "cluster N has high monetary" interpretations.
 */
export function featureStats(rows: RfmRow[]): {
  meanR: number;
  meanF: number;
  meanM: number;
  stdR: number;
  stdF: number;
  stdM: number;
} {
  const logR = rows.map((r) => log1p(r.recencyDays));
  const logF = rows.map((r) => log1p(r.frequency));
  const logM = rows.map((r) => log1p(r.monetary));
  return {
    meanR: mean(logR),
    meanF: mean(logF),
    meanM: mean(logM),
    stdR: std(logR),
    stdF: std(logF),
    stdM: std(logM),
  };
}

function round4(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 10000) / 10000;
}
