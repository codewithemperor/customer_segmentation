// Evaluation metrics — Phase 4 (silhouette) + Phase 6 (DB, CH, entropy, Gini).
//
// All functions are pure: they take arrays of numbers or labels and return
// a single metric. They're shared by the K-Means engine (silhouette), the
// diagnostics module (silhouette per k), and the upcoming evaluation panel.

import { mean } from "./stats";

/** Euclidean distance between two equal-length vectors. */
export function euclidean(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

/**
 * Shannon entropy of a discrete distribution (counts array).
 * Returns the raw entropy in nats (ln-based). Normalise by ln(k) yourself
 * if you need the 0–1 form.
 */
export function entropy(counts: number[]): number {
  const total = counts.reduce((s, c) => s + c, 0);
  if (total === 0) return 0;
  let h = 0;
  for (const c of counts) {
    if (c === 0) continue;
    const p = c / total;
    h -= p * Math.log(p);
  }
  return h;
}

/**
 * Normalised entropy in [0, 1]. 1 = perfectly balanced across k bins.
 * `k` is the number of bins (segments / clusters).
 */
export function normalizedEntropy(counts: number[], k: number): number {
  if (k <= 1) return 0;
  return entropy(counts) / Math.log(k);
}

/**
 * Gini coefficient of a distribution (counts array), in [0, 1].
 * 0 = perfectly balanced, 1 = all mass in one bin.
 */
export function gini(counts: number[]): number {
  const total = counts.reduce((s, c) => s + c, 0);
  if (total === 0) return 0;
  const n = counts.length;
  const sorted = [...counts].sort((a, b) => a - b);
  // Gini = (Σᵢ (2i - n - 1) · xᵢ) / (n · Σxᵢ)
  let weighted = 0;
  for (let i = 0; i < n; i++) {
    weighted += (2 * (i + 1) - n - 1) * sorted[i];
  }
  return weighted / (n * total);
}

/**
 * Silhouette coefficient for a clustering.
 *
 * For each point i:
 *   a(i) = mean distance to other points in the same cluster
 *   b(i) = min over other clusters of mean distance to points in that cluster
 *   s(i) = (b - a) / max(a, b)   (0 if the cluster has only 1 point)
 * Silhouette = mean of all s(i).
 *
 * O(N²) — fine for the sandbox (~390 customers).
 */
export function silhouetteScore(
  X: number[][],
  labels: number[],
  k: number
): number {
  const n = X.length;
  if (n === 0 || k <= 1) return 0;

  // Group point indices by cluster.
  const clusters: number[][] = Array.from({ length: k }, () => []);
  for (let i = 0; i < n; i++) {
    clusters[labels[i]]?.push(i);
  }

  let totalSil = 0;
  let counted = 0;

  for (let i = 0; i < n; i++) {
    const ownCluster = clusters[labels[i]];
    if (!ownCluster || ownCluster.length <= 1) {
      // Singleton cluster → s(i) = 0 by convention.
      continue;
    }

    // a(i): mean intra-cluster distance (exclude self)
    let sumA = 0;
    for (const j of ownCluster) {
      if (j !== i) sumA += euclidean(X[i], X[j]);
    }
    const a = sumA / (ownCluster.length - 1);

    // b(i): min over other clusters of mean distance
    let b = Infinity;
    for (let c = 0; c < k; c++) {
      if (c === labels[i] || clusters[c].length === 0) continue;
      let sumB = 0;
      for (const j of clusters[c]) {
        sumB += euclidean(X[i], X[j]);
      }
      const meanB = sumB / clusters[c].length;
      if (meanB < b) b = meanB;
    }

    if (b === Infinity) {
      // No other non-empty cluster → s(i) = 0
      continue;
    }

    const s = (b - a) / Math.max(a, b);
    totalSil += s;
    counted++;
  }

  return counted > 0 ? totalSil / counted : 0;
}

/**
 * Davies-Bouldin index (lower is better).
 * DB = mean over i of max_{j≠i} ( (σᵢ + σⱼ) / d(cᵢ, cⱼ) )
 * where σᵢ is the mean intra-cluster distance and cᵢ is the centroid.
 */
export function daviesBouldin(
  X: number[][],
  labels: number[],
  centroids: number[][],
  k: number
): number {
  const n = X.length;
  if (n === 0 || k <= 1) return 0;

  const clusters: number[][] = Array.from({ length: k }, () => []);
  for (let i = 0; i < n; i++) clusters[labels[i]]?.push(i);

  // σᵢ — mean intra-cluster distance
  const sigma: number[] = new Array(k).fill(0);
  for (let c = 0; c < k; c++) {
    if (clusters[c].length === 0) continue;
    let s = 0;
    for (const i of clusters[c]) {
      s += euclidean(X[i], centroids[c]);
    }
    sigma[c] = s / clusters[c].length;
  }

  let sum = 0;
  let validPairs = 0;
  for (let i = 0; i < k; i++) {
    if (clusters[i].length === 0) continue;
    let maxRatio = 0;
    for (let j = 0; j < k; j++) {
      if (j === i || clusters[j].length === 0) continue;
      const d = euclidean(centroids[i], centroids[j]);
      if (d === 0) continue;
      const ratio = (sigma[i] + sigma[j]) / d;
      if (ratio > maxRatio) maxRatio = ratio;
    }
    sum += maxRatio;
    validPairs++;
  }

  return validPairs > 0 ? sum / validPairs : 0;
}

/**
 * Calinski-Harabasz index (higher is better).
 * CH = [ Σᵢ nᵢ·||cᵢ − c||² / (k−1) ] / [ Σᵢ Σ ||x − cᵢ||² / (N−k) ]
 * where c is the global centroid.
 */
export function calinskiHarabasz(
  X: number[][],
  labels: number[],
  centroids: number[][],
  k: number
): number {
  const n = X.length;
  if (n <= k || k <= 1) return 0;

  const dim = X[0].length;

  // Global centroid
  const globalC: number[] = new Array(dim).fill(0);
  for (const x of X) {
    for (let d = 0; d < dim; d++) globalC[d] += x[d];
  }
  for (let d = 0; d < dim; d++) globalC[d] /= n;

  // Between-cluster dispersion (numerator)
  const clusters: number[][] = Array.from({ length: k }, () => []);
  for (let i = 0; i < n; i++) clusters[labels[i]]?.push(i);

  let between = 0;
  for (let c = 0; c < k; c++) {
    const nc = clusters[c].length;
    if (nc === 0) continue;
    between += nc * euclidean(centroids[c], globalC) ** 2;
  }

  // Within-cluster dispersion (denominator)
  let within = 0;
  for (let c = 0; c < k; c++) {
    for (const i of clusters[c]) {
      within += euclidean(X[i], centroids[c]) ** 2;
    }
  }

  if (within === 0) return 0;
  return (between / (k - 1)) / (within / (n - k));
}
