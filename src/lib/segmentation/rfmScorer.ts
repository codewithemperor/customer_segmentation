// RFM quintile scorer — Phase 4, F4.1.
//
// Bins each RFM dimension into quintiles (1–5) using 20/40/60/80th
// percentiles, then maps the 3-digit score to a named segment.
//
// Scoring direction:
//   R: INVERTED — smaller recency → higher score (5 = most recent)
//   F: ascending — higher frequency → higher score
//   M: ascending — higher monetary → higher score
//
// Named segment taxonomy follows the standard RFM rule table. The rules
// are checked in priority order so every (R,F,M) triple maps to exactly
// one segment. Two gaps in the classic table (R∈{1,2}, F=3) are folded
// into "At Risk" — see SEGMENT_RULES comment below.

import type { RfmRow, RfmScoredLabel, RfmScoringResult } from "./types";
import { percentile } from "./stats";
import { entropy, normalizedEntropy, gini } from "./metrics";

/**
 * Bin a value into a 1–5 quintile score using percentile boundaries.
 *
 * @param value   The value to score.
 * @param bounds  [p20, p40, p60, p80] — the four cut points.
 * @param invert  When true, smaller values get higher scores (used for R).
 * @returns Score in {1, 2, 3, 4, 5}.
 */
function quintile(
  value: number,
  bounds: [number, number, number, number],
  invert: boolean
): number {
  // For ascending (F, M): value <= p20 → 1, …, value > p80 → 5
  // For inverted (R): value <= p20 → 5, …, value > p80 → 1
  let bin: number;
  if (value <= bounds[0]) bin = 0;
  else if (value <= bounds[1]) bin = 1;
  else if (value <= bounds[2]) bin = 2;
  else if (value <= bounds[3]) bin = 3;
  else bin = 4;
  return invert ? 5 - bin : bin + 1;
}

/**
 * Named-segment rule table.
 *
 * Rules are evaluated in order; the first match wins. This guarantees
 * every (R,F,M) triple in {1..5}³ maps to exactly one segment.
 *
 * Note on "At Risk": the classic table says "R 1–2, F≥4". That leaves a
 * gap for R∈{1,2}, F=3 (no rule matches). We extend "At Risk" to F≥3 —
 * a defensible interpretation (low-recency, mid-frequency customers are
 * indeed at risk of churning).
 *
 * Order rationale:
 *   1. Champions (best of the best) — most specific, checked first.
 *   2. Cannot Lose Them (high-value but lapsed) — subset of At Risk, checked before it.
 *   3. At Risk (lapsed, were engaged) — broad low-recency rule.
 *   4. Loyal (frequent, not lapsed, not champion) — F≥4 with R≥3 implied.
 *   5–9. Mid-tier segments ordered from most-specific to least-specific.
 *   10. Lost (worst of the worst) — most specific of the low end.
 *   11. Hibernating (catch-all for low R+F).
 */
interface SegmentRule {
  segment: string;
  test: (r: number, f: number, m: number) => boolean;
}

const SEGMENT_RULES: SegmentRule[] = [
  { segment: "Champions", test: (r, f, m) => r >= 4 && f >= 4 && m >= 4 },
  { segment: "Cannot Lose Them", test: (r, f, m) => r <= 2 && f >= 4 && m >= 4 },
  { segment: "At Risk", test: (r, f) => r <= 2 && f >= 3 },
  { segment: "Loyal", test: (_r, f) => f >= 4 },
  { segment: "New Customers", test: (r, f) => r >= 4 && f === 1 },
  { segment: "Promising", test: (r, f, m) => r >= 4 && f <= 2 && m <= 2 },
  { segment: "Need Attention", test: (r, f) => r === 3 && f === 3 },
  { segment: "About to Sleep", test: (r, f) => r === 3 && f <= 2 },
  { segment: "Potential Loyalist", test: (r, f) => r >= 3 && (f === 2 || f === 3) },
  { segment: "Lost", test: (r, f, m) => r === 1 && f === 1 && m === 1 },
  { segment: "Hibernating", test: (r, f) => r <= 2 && f <= 2 },
];

/** Human-readable descriptions for each segment (used in Phase 6 narrative). */
export const SEGMENT_DESCRIPTIONS: Record<string, string> = {
  Champions: "Bought recently, buy often, and spend the most. Your best customers.",
  "Cannot Lose Them": "Made big purchases and visited often, but haven't returned lately.",
  "At Risk": "Purchased decently in the past but haven't bought recently.",
  Loyal: "Consistent repeat buyers — the backbone of your revenue.",
  "New Customers": "First purchase was recent; relationship just beginning.",
  Promising: "Recent shoppers with low spend — potential to grow.",
  "Need Attention": "Average on all fronts — a nudge could push them either way.",
  "About to Sleep": "Below-average recency and frequency; may go dormant.",
  "Potential Loyalist": "Recent, with some repeat activity — nurture into Loyal.",
  Lost: "Lowest scores across the board; effectively churned.",
  Hibernating: "Low recency and frequency; mostly inactive.",
};

/** Canonical display order for segments (best → worst). */
export const SEGMENT_ORDER = [
  "Champions",
  "Loyal",
  "Potential Loyalist",
  "New Customers",
  "Promising",
  "Need Attention",
  "About to Sleep",
  "At Risk",
  "Cannot Lose Them",
  "Hibernating",
  "Lost",
] as const;

/** Map a 3-digit (R,F,M) score to its named segment. */
export function mapSegment(r: number, f: number, m: number): string {
  for (const rule of SEGMENT_RULES) {
    if (rule.test(r, f, m)) return rule.segment;
  }
  // Fallback (should be unreachable given the rule coverage).
  return "Hibernating";
}

/**
 * Run RFM quintile scoring on a customer-level RFM table.
 *
 * Returns the full RfmScoringResult: per-customer labels + segment counts
 * + balance metrics (entropy, Gini).
 */
export function scoreRfm(rows: RfmRow[]): RfmScoringResult {
  if (rows.length === 0) {
    return {
      labels: [],
      segmentCounts: {},
      metrics: { segmentCount: 0, entropy: 0, normalizedEntropy: 0, gini: 0 },
    };
  }

  // Compute percentile boundaries for each dimension.
  const recencies = rows.map((r) => r.recencyDays);
  const frequencies = rows.map((r) => r.frequency);
  const monetaries = rows.map((r) => r.monetary);

  const rBounds: [number, number, number, number] = [
    percentile(recencies, 20),
    percentile(recencies, 40),
    percentile(recencies, 60),
    percentile(recencies, 80),
  ];
  const fBounds: [number, number, number, number] = [
    percentile(frequencies, 20),
    percentile(frequencies, 40),
    percentile(frequencies, 60),
    percentile(frequencies, 80),
  ];
  const mBounds: [number, number, number, number] = [
    percentile(monetaries, 20),
    percentile(monetaries, 40),
    percentile(monetaries, 60),
    percentile(monetaries, 80),
  ];

  const labels: RfmScoredLabel[] = rows.map((row) => {
    const r = quintile(row.recencyDays, rBounds, true); // inverted
    const f = quintile(row.frequency, fBounds, false);
    const m = quintile(row.monetary, mBounds, false);
    return {
      customerId: row.customerId,
      r,
      f,
      m,
      score: `${r}${f}${m}`,
      segment: mapSegment(r, f, m),
      recencyDays: row.recencyDays,
      frequency: row.frequency,
      monetary: row.monetary,
    };
  });

  // Count customers per segment.
  const segmentCounts: Record<string, number> = {};
  for (const label of labels) {
    segmentCounts[label.segment] = (segmentCounts[label.segment] ?? 0) + 1;
  }

  const segmentCount = Object.keys(segmentCounts).length;
  const counts = Object.values(segmentCounts);
  const h = entropy(counts);
  const ne = normalizedEntropy(counts, segmentCount);
  const g = gini(counts);

  return {
    labels,
    segmentCounts,
    metrics: {
      segmentCount,
      entropy: round4(h),
      normalizedEntropy: round4(ne),
      gini: round4(g),
    },
  };
}

function round4(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 10000) / 10000;
}
