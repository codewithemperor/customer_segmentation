// Evaluation module — Phase 6, F6.1–F6.4.
//
// Pure functions that compute intrinsic clustering metrics (inertia,
// silhouette, Davies-Bouldin, Calinski-Harabasz), segment balance (entropy,
// Gini), the RFM-vs-K-Means crossover matrix, and rule-based segment
// narratives.
//
// The K-Means centroids are NOT persisted (Phase 4 omitted them to keep the
// SegmentResult payload small). They are reconstructed here from the persisted
// labels + the RFM table — the feature transform (z-score of log1p) is
// deterministic, so the reconstructed centroids match the final Lloyd's-update
// centroids exactly. This lets us compute DB / CH on demand without changing
// the schema.
//
// All functions are pure (input → output, no side effects) and shared by the
// /api/metrics route and (potentially) the client evaluation components.

import type {
  RfmRow,
  RfmScoredLabel,
  KmeansLabel,
  SegmentBalance,
  SegmentSummary,
  ClusterSummary,
  KmeansEvaluation,
  RfmEvaluation,
  KmeansEvaluationSummary,
  CrossoverMatrix,
  SegmentNarrative,
} from "./types";
import { log1p, zscore } from "./stats";
import {
  silhouetteScore,
  daviesBouldin,
  calinskiHarabasz,
  entropy,
  normalizedEntropy,
  gini,
  euclidean,
} from "./metrics";
import { SEGMENT_ORDER, SEGMENT_DESCRIPTIONS } from "./rfmScorer";

// ---------------------------------------------------------------------------
// Feature matrix (must match kmeans.ts exactly)
// ---------------------------------------------------------------------------

/**
 * Build the standardized feature matrix X[i] = [z(log1p(R)), z(log1p(F)), z(log1p(M))].
 * Identical transform to kmeans.ts so reconstructed centroids match the
 * original run.
 */
export function buildFeatureMatrix(rows: RfmRow[]): number[][] {
  const zR = zscore(rows.map((r) => log1p(r.recencyDays)));
  const zF = zscore(rows.map((r) => log1p(r.frequency)));
  const zM = zscore(rows.map((r) => log1p(r.monetary)));
  return zR.map((r, i) => [r, zF[i], zM[i]]);
}

// ---------------------------------------------------------------------------
// Centroid + inertia reconstruction from labels
// ---------------------------------------------------------------------------

/**
 * Recompute centroids as the mean of each cluster's points in feature space.
 * Matches the Lloyd's update step. Empty clusters are left at the origin
 * (shouldn't happen post-convergence, but handled defensively).
 */
export function computeCentroidsFromLabels(
  X: number[][],
  labels: number[],
  k: number
): number[][] {
  const dim = X[0]?.length ?? 0;
  const centroids: number[][] = Array.from({ length: k }, () =>
    new Array(dim).fill(0)
  );
  const counts = new Array<number>(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    const c = labels[i];
    if (c < 0 || c >= k) continue;
    counts[c]++;
    for (let d = 0; d < dim; d++) centroids[c][d] += X[i][d];
  }
  for (let c = 0; c < k; c++) {
    if (counts[c] === 0) continue;
    for (let d = 0; d < dim; d++) centroids[c][d] /= counts[c];
  }
  return centroids;
}

/** Sum of squared distances of each point to its assigned centroid (WCSS). */
export function computeInertia(
  X: number[][],
  labels: number[],
  centroids: number[][]
): number {
  let inertia = 0;
  for (let i = 0; i < X.length; i++) {
    const c = labels[i];
    if (c < 0 || c >= centroids.length) continue;
    const d = euclidean(X[i], centroids[c]);
    inertia += d * d;
  }
  return inertia;
}

// ---------------------------------------------------------------------------
// K-Means evaluation
// ---------------------------------------------------------------------------

/**
 * Evaluate a persisted K-Means result.
 *
 * Reconstructs the feature matrix from `rows`, aligns the persisted labels by
 * customerId (they're stored sorted by cluster→id, NOT in row order), then
 * recomputes centroids, inertia, silhouette, DB, and CH.
 *
 * @param rows          The persisted RFM table (source of truth for R/F/M).
 * @param kmeansLabels  The persisted K-Means per-customer cluster labels.
 * @param k             The cluster count from the persisted params.
 */
export function evaluateKmeans(
  rows: RfmRow[],
  kmeansLabels: KmeansLabel[],
  k: number
): KmeansEvaluation {
  const n = rows.length;

  // customerId → row index, so we can align persisted labels to rows.
  const indexById = new Map<string, number>();
  rows.forEach((r, i) => indexById.set(r.customerId, i));

  const X = buildFeatureMatrix(rows);
  const rawLabels = new Array<number>(n).fill(-1);
  let matched = 0;
  for (const l of kmeansLabels) {
    const idx = indexById.get(l.customerId);
    if (idx !== undefined) {
      rawLabels[idx] = l.cluster;
      matched++;
    }
  }

  // Defensive: only keep rows that have a matching cluster assignment.
  const validIdx: number[] = [];
  for (let i = 0; i < n; i++) {
    if (rawLabels[i] >= 0 && rawLabels[i] < k) validIdx.push(i);
  }
  const Xv = validIdx.map((i) => X[i]);
  const labelsV = validIdx.map((i) => rawLabels[i]);

  const centroids = computeCentroidsFromLabels(Xv, labelsV, k);
  const inertia = computeInertia(Xv, labelsV, centroids);
  const silhouette = silhouetteScore(Xv, labelsV, k);
  const db = daviesBouldin(Xv, labelsV, centroids, k);
  const ch = calinskiHarabasz(Xv, labelsV, centroids, k);

  const clusterSizes = new Array<number>(k).fill(0);
  for (const l of labelsV) clusterSizes[l]++;

  const balance: SegmentBalance = {
    entropy: round4(entropy(clusterSizes)),
    normalizedEntropy: round4(normalizedEntropy(clusterSizes, k)),
    gini: round4(gini(clusterSizes)),
  };

  return {
    k,
    inertia: round4(inertia),
    silhouette: round4(silhouette),
    daviesBouldin: round4(db),
    calinskiHarabasz: round4(ch),
    clusterSizes,
    balance,
  };
}

/**
 * Build per-cluster summaries (count, pct, mean R/F/M) from persisted labels.
 * Independent of the feature-space reconstruction above.
 */
export function buildClusterSummaries(
  kmeansLabels: KmeansLabel[]
): ClusterSummary[] {
  const groups = new Map<number, KmeansLabel[]>();
  for (const l of kmeansLabels) {
    const arr = groups.get(l.cluster);
    if (arr) arr.push(l);
    else groups.set(l.cluster, [l]);
  }
  const total = kmeansLabels.length;
  const summaries: ClusterSummary[] = [];
  for (const [cluster, members] of groups) {
    const n = members.length;
    summaries.push({
      cluster,
      count: n,
      pct: total > 0 ? round2((n / total) * 100) : 0,
      meanRecency: round2(members.reduce((s, l) => s + l.recencyDays, 0) / n),
      meanFrequency: round2(members.reduce((s, l) => s + l.frequency, 0) / n),
      meanMonetary: round2(members.reduce((s, l) => s + l.monetary, 0) / n),
    });
  }
  summaries.sort((a, b) => a.cluster - b.cluster);
  return summaries;
}

// ---------------------------------------------------------------------------
// RFM evaluation
// ---------------------------------------------------------------------------

/**
 * Evaluate a persisted RFM scoring result: segment count, balance metrics,
 * and per-segment summaries (sorted by canonical segment order).
 */
export function evaluateRfm(rfmLabels: RfmScoredLabel[]): RfmEvaluation {
  const total = rfmLabels.length;
  const groups = new Map<string, RfmScoredLabel[]>();
  for (const l of rfmLabels) {
    const arr = groups.get(l.segment);
    if (arr) arr.push(l);
    else groups.set(l.segment, [l]);
  }

  const summaryBySegment = new Map<string, SegmentSummary>();
  for (const [segment, members] of groups) {
    const n = members.length;
    summaryBySegment.set(segment, {
      segment,
      count: n,
      pct: total > 0 ? round2((n / total) * 100) : 0,
      meanRecency: round2(members.reduce((s, l) => s + l.recencyDays, 0) / n),
      meanFrequency: round2(members.reduce((s, l) => s + l.frequency, 0) / n),
      meanMonetary: round2(members.reduce((s, l) => s + l.monetary, 0) / n),
    });
  }

  // Sort by canonical segment order (best → worst); unknown segments last.
  const segmentSummaries = SEGMENT_ORDER.filter((s) => summaryBySegment.has(s))
    .map((s) => summaryBySegment.get(s)!)
    .concat(
      [...summaryBySegment.keys()]
        .filter((s) => !SEGMENT_ORDER.includes(s as (typeof SEGMENT_ORDER)[number]))
        .map((s) => summaryBySegment.get(s)!)
    );

  const counts = segmentSummaries.map((s) => s.count);
  const k = segmentSummaries.length;

  return {
    segmentCount: k,
    totalCustomers: total,
    balance: {
      entropy: round4(entropy(counts)),
      normalizedEntropy: round4(normalizedEntropy(counts, k)),
      gini: round4(gini(counts)),
    },
    segmentSummaries,
  };
}

// ---------------------------------------------------------------------------
// Crossover matrix (RFM segments × K-Means clusters)
// ---------------------------------------------------------------------------

/**
 * Build the crossover matrix: how RFM segments map onto K-Means clusters.
 *
 * Joins both label sets on customerId, counts the joint frequency of each
 * (segment, cluster) pair, and derives the dominant cluster per segment and
 * the dominant segment per cluster. Returns null if either label set is
 * missing or empty.
 *
 * @param rfmLabels     Persisted RFM scored labels (null if not run).
 * @param kmeansLabels  Persisted K-Means labels (null if not run).
 * @param segmentOrder  Canonical segment order for row sorting.
 */
export function buildCrossoverMatrix(
  rfmLabels: RfmScoredLabel[] | null,
  kmeansLabels: KmeansLabel[] | null,
  segmentOrder: readonly string[] = SEGMENT_ORDER
): CrossoverMatrix | null {
  if (
    !rfmLabels ||
    !kmeansLabels ||
    rfmLabels.length === 0 ||
    kmeansLabels.length === 0
  ) {
    return null;
  }

  const rfmMap = new Map<string, string>(); // customerId → segment
  for (const l of rfmLabels) rfmMap.set(l.customerId, l.segment);
  const kmeansMap = new Map<string, number>(); // customerId → cluster
  for (const l of kmeansLabels) kmeansMap.set(l.customerId, l.cluster);

  const segmentSet = new Set<string>();
  const clusterSet = new Set<number>();
  const joint: { segment: string; cluster: number }[] = [];
  for (const [cid, segment] of rfmMap) {
    const cluster = kmeansMap.get(cid);
    if (cluster !== undefined) {
      segmentSet.add(segment);
      clusterSet.add(cluster);
      joint.push({ segment, cluster });
    }
  }

  if (joint.length === 0) return null;

  const segments = segmentOrder.filter((s) => segmentSet.has(s));
  // Append any unknown segments at the end (defensive — shouldn't happen).
  for (const s of segmentSet) {
    if (!segments.includes(s)) segments.push(s);
  }
  const clusters = [...clusterSet].sort((a, b) => a - b);
  const segIdx = new Map(segments.map((s, i) => [s, i]));
  const cluIdx = new Map(clusters.map((c, i) => [c, i]));

  const cells = segments.map(() => clusters.map(() => 0));
  const rowTotals = new Array(segments.length).fill(0);
  const colTotals = new Array(clusters.length).fill(0);

  for (const { segment, cluster } of joint) {
    const si = segIdx.get(segment);
    const ci = cluIdx.get(cluster);
    if (si === undefined || ci === undefined) continue;
    cells[si][ci]++;
    rowTotals[si]++;
    colTotals[ci]++;
  }

  const dominantClusterPerSegment = segments.map((segment, si) => {
    let bestCi = 0;
    let bestCount = -1;
    for (let ci = 0; ci < clusters.length; ci++) {
      if (cells[si][ci] > bestCount) {
        bestCount = cells[si][ci];
        bestCi = ci;
      }
    }
    return {
      segment,
      cluster: clusters[bestCi] ?? 0,
      count: Math.max(0, bestCount),
      pct: rowTotals[si] > 0 ? round2((bestCount / rowTotals[si]) * 100) : 0,
    };
  });

  const dominantSegmentPerCluster = clusters.map((cluster, ci) => {
    let bestSi = 0;
    let bestCount = -1;
    for (let si = 0; si < segments.length; si++) {
      if (cells[si][ci] > bestCount) {
        bestCount = cells[si][ci];
        bestSi = si;
      }
    }
    return {
      cluster,
      segment: segments[bestSi] ?? "",
      count: Math.max(0, bestCount),
      pct: colTotals[ci] > 0 ? round2((bestCount / colTotals[ci]) * 100) : 0,
    };
  });

  return {
    segments,
    clusters,
    cells,
    rowTotals,
    colTotals,
    total: joint.length,
    dominantClusterPerSegment,
    dominantSegmentPerCluster,
  };
}

// ---------------------------------------------------------------------------
// Rule-based segment narrative (F6.3 — no LLM, no external API)
// ---------------------------------------------------------------------------

/**
 * Generate a rule-based narrative for a segment: a plain-English description
 * (from the canonical SEGMENT_DESCRIPTIONS table) + a suggested marketing
 * action keyed on the segment name.
 *
 * No external API calls — this keeps Phase 6 self-contained (the student
 * doesn't need a paid LLM key).
 */
export function segmentNarrative(
  segment: string,
  _stats: SegmentSummary
): SegmentNarrative {
  const description = SEGMENT_DESCRIPTIONS[segment] ?? "Custom segment.";
  const action = segmentAction(segment);
  return { segment, description, action };
}

/** Suggested marketing action per segment — rule-based templates. */
function segmentAction(segment: string): string {
  switch (segment) {
    case "Champions":
      return "Reward with exclusive perks and early access; ask for referrals and reviews. Avoid discounting — they'll buy at full price.";
    case "Loyal":
      return "Upsell higher-margin products; enrol in a loyalty programme; send thank-you offers to reinforce the habit.";
    case "Potential Loyalist":
      return "Offer membership or subscription incentives; recommend products they haven't tried yet to deepen engagement.";
    case "New Customers":
      return "Send onboarding emails with support resources; offer a time-limited welcome discount to drive a second purchase.";
    case "Promising":
      return "Nurture with targeted content and small discounts to build a purchase habit before they lapse.";
    case "Need Attention":
      return "Send a reactivation offer (e.g. limited-time discount) and highlight new arrivals to re-spark interest.";
    case "About to Sleep":
      return "Re-engage with personalised recommendations before they go dormant — a small nudge now is cheaper than a win-back later.";
    case "At Risk":
      return "Run a win-back campaign with a strong incentive (free shipping or sizeable discount) before they churn completely.";
    case "Cannot Lose Them":
      return "High-value win-back: personal outreach, a premium offer, and a survey to understand why they left.";
    case "Hibernating":
      return "Low-cost reactivation test (one email); otherwise deprioritise spend on this group.";
    case "Lost":
      return "Suppress from active campaigns; consider one final reactivation email, then retire them from the mailing list.";
    default:
      return "Tailor a campaign to this segment's mean RFM profile.";
  }
}

// ---------------------------------------------------------------------------
// Round helpers
// ---------------------------------------------------------------------------

function round2(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}

function round4(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 10000) / 10000;
}

// Re-export SEGMENT_ORDER so callers can import everything from one place.
export { SEGMENT_ORDER, SEGMENT_DESCRIPTIONS };
