// Optimal-k diagnostics — Phase 4, F4.3.
//
// Computes inertia (elbow) and silhouette for k = kMin..kMax, then picks
// the optimal k as the silhouette argmax.
//
// Both functions reuse the kmeans engine + silhouette metric. The heaviest
// call is silhouette (O(N²) per k), but for ~390 customers and 9 k-values
// it's well under a second.

import type { RfmRow, DiagnosticsResult } from "./types";
import { kmeans } from "./kmeans";

export interface DiagnosticsOptions {
  kMin?: number;
  kMax?: number;
  seed?: number;
  maxIter?: number;
}

/**
 * Run elbow + silhouette diagnostics over a range of k.
 *
 * Returns `{ elbow, silhouette, optimalK }` where:
 *   - elbow[i] = { k, inertia } for each k
 *   - silhouette[i] = { k, silhouette } for each k
 *   - optimalK = k with the highest silhouette
 */
export function runDiagnostics(
  rows: RfmRow[],
  opts: DiagnosticsOptions = {}
): DiagnosticsResult {
  const kMin = opts.kMin ?? 2;
  const kMax = opts.kMax ?? 10;
  const seed = opts.seed ?? 42;
  const maxIter = opts.maxIter ?? 100;

  const elbow: { k: number; inertia: number }[] = [];
  const silhouette: { k: number; silhouette: number }[] = [];

  for (let k = kMin; k <= kMax; k++) {
    // Guard: can't have more clusters than points
    if (k > rows.length) break;
    const result = kmeans(rows, { k, seed, maxIter });
    elbow.push({ k, inertia: result.inertia });
    silhouette.push({ k, silhouette: result.silhouette });
  }

  // Optimal k = argmax silhouette
  let optimalK = kMin;
  let bestSil = -Infinity;
  for (const s of silhouette) {
    if (s.silhouette > bestSil) {
      bestSil = s.silhouette;
      optimalK = s.k;
    }
  }

  return {
    elbow,
    silhouette,
    optimalK,
    computedAt: new Date().toISOString(),
  };
}
