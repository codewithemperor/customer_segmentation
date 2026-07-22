"use client";

// Cluster trait summaries for the segmentation result view.
//
// Given the K-Means labels (each carrying recencyDays / frequency / monetary),
// compute per-cluster means and compare them against the overall mean to
// produce:
//   - a short headline ("High spend · recent · frequent")
//   - a full-sentence meaning ("These customers spend well, buy often, and
//     purchased recently — your most engaged segment.")
//   - a per-dimension interpretation (Higher / Lower / Average) with the
//     numeric delta, for the detail rows.

import type { KmeansLabel } from "@/lib/segmentation/types";
import { fmtMoney, fmtNaira } from "./chart-helpers";

/** Qualitative band for a dimension vs. the overall mean. */
type Band = "higher" | "lower" | "average";

export interface DimensionReading {
  /** Raw mean for this cluster. */
  value: number;
  /** Comparison vs overall mean. */
  band: Band;
  /** Signed percentage delta vs the overall mean (e.g. +24.5, -12.0). */
  deltaPct: number;
}

export interface ClusterTrait {
  cluster: number;
  count: number;
  pct: number;
  meanRecency: number;
  meanFrequency: number;
  meanMonetary: number;
  /** Short label like "High spend · recent · frequent". */
  headline: string;
  /** Full sentence describing what the cluster means. */
  meaning: string;
  /** Per-dimension readings, for the detail rows / drawer. */
  dimensions: {
    recency: DimensionReading;
    frequency: DimensionReading;
    monetary: DimensionReading;
  };
}

/** Threshold (in %) below which a dimension is treated as "average". */
const AVERAGE_BAND_PCT = 8;

/**
 * Build per-cluster trait summaries. Recency is inverted when comparing
 * (lower days = "recent" = good) so all three dimensions read in the same
 * positive direction.
 */
export function buildClusterTraits(labels: KmeansLabel[]): ClusterTrait[] {
  if (labels.length === 0) return [];

  // Overall means.
  let sumR = 0;
  let sumF = 0;
  let sumM = 0;
  for (const l of labels) {
    sumR += l.recencyDays;
    sumF += l.frequency;
    sumM += l.monetary;
  }
  const overallR = sumR / labels.length;
  const overallF = sumF / labels.length;
  const overallM = sumM / labels.length;

  // Group by cluster.
  const groups = new Map<number, KmeansLabel[]>();
  for (const l of labels) {
    const arr = groups.get(l.cluster);
    if (arr) arr.push(l);
    else groups.set(l.cluster, [l]);
  }

  const total = labels.length;
  const traits: ClusterTrait[] = [];

  for (const [cluster, members] of groups) {
    const n = members.length;
    let gR = 0;
    let gF = 0;
    let gM = 0;
    for (const m of members) {
      gR += m.recencyDays;
      gF += m.frequency;
      gM += m.monetary;
    }
    const meanRecency = gR / n;
    const meanFrequency = gF / n;
    const meanMonetary = gM / n;

    const recencyReading = reading(meanRecency, overallR, /* invert */ true);
    const frequencyReading = reading(meanFrequency, overallF, /* invert */ false);
    const monetaryReading = reading(meanMonetary, overallM, /* invert */ false);

    // Headline — short phrases per dimension.
    const parts: string[] = [];
    if (monetaryReading.band === "higher") parts.push("High spend");
    else if (monetaryReading.band === "lower") parts.push("Low spend");
    if (frequencyReading.band === "higher") parts.push("Frequent");
    else if (frequencyReading.band === "lower") parts.push("Infrequent");
    if (recencyReading.band === "higher") parts.push("Recent");
    else if (recencyReading.band === "lower") parts.push("Dormant");

    const headline = parts.length > 0 ? parts.join(" · ") : "Average across all";

    // Build a full-sentence meaning from the strongest signals.
    const meaning = buildMeaning(
      recencyReading,
      frequencyReading,
      monetaryReading
    );

    traits.push({
      cluster,
      count: n,
      pct: total > 0 ? (n / total) * 100 : 0,
      meanRecency: round2(meanRecency),
      meanFrequency: round2(meanFrequency),
      meanMonetary: round2(meanMonetary),
      headline,
      meaning,
      dimensions: {
        recency: recencyReading,
        frequency: frequencyReading,
        monetary: monetaryReading,
      },
    });
  }

  traits.sort((a, b) => a.cluster - b.cluster);
  return traits;
}

/** Compute a band + delta% for one dimension vs the overall mean. */
function reading(
  value: number,
  overall: number,
  invert: boolean
): DimensionReading {
  if (overall === 0) {
    return { value: round2(value), band: "average", deltaPct: 0 };
  }
  const rawDelta = ((value - overall) / overall) * 100;
  // For recency, lower is better — flip the sign so "higher band" still means
  // "more favourable".
  const signedDelta = invert ? -rawDelta : rawDelta;
  let band: Band = "average";
  if (signedDelta >= AVERAGE_BAND_PCT) band = "higher";
  else if (signedDelta <= -AVERAGE_BAND_PCT) band = "lower";
  return { value: round2(value), band, deltaPct: round2(rawDelta) };
}

/** Compose a full sentence describing the cluster's behavioural meaning. */
function buildMeaning(
  recency: DimensionReading,
  frequency: DimensionReading,
  monetary: DimensionReading
): string {
  const fav = [monetary.band, frequency.band, recency.band].filter(
    (b) => b === "higher"
  ).length;
  const unfav = [monetary.band, frequency.band, recency.band].filter(
    (b) => b === "lower"
  ).length;

  // Edge cases first.
  if (fav >= 2) {
    return "Your most valuable customers — strong on spend, frequency, or recency. Protect and reward them.";
  }
  if (unfav >= 2) {
    return "Under-engaged customers — low spend, infrequent, or gone quiet. Candidates for win-back offers.";
  }
  if (recency.band === "higher" && frequency.band !== "lower") {
    return "Recently active customers with room to grow. A good moment to encourage a repeat purchase.";
  }
  if (monetary.band === "higher" && frequency.band === "lower") {
    return "High-value but infrequent buyers. They spend when they return — worth nudging back periodically.";
  }
  return "An average segment — close to the overall mean on spend, frequency, and recency.";
}

function round2(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}

/** Format a monetary value with a ₦ prefix. */
export function fmtMoneySigned(n: number): string {
  return fmtNaira(n);
}

/** Format a signed percentage, e.g. "+24.5%" / "-8.0%". */
export function fmtSignedPct(p: number): string {
  const sign = p > 0 ? "+" : "";
  return `${sign}${p.toFixed(1)}%`;
}

// ---------------------------------------------------------------------------
// Per-customer explanation — why a customer belongs to their cluster
// ---------------------------------------------------------------------------

export interface CustomerReading {
  dimension: "Recency" | "Frequency" | "Monetary";
  /** The customer's raw value. */
  value: number;
  /** The cluster's mean for this dimension. */
  clusterMean: number;
  /** Band vs the cluster mean. */
  band: Band;
  /** Signed % delta vs the cluster mean. */
  deltaPct: number;
  /** Human-readable phrase, e.g. "spends far more than cluster average". */
  phrase: string;
}

export interface CustomerExplanation {
  customerId: string;
  cluster: number;
  readings: CustomerReading[];
  /** One-line summary reason. */
  reason: string;
}

/**
 * Explain why a customer sits in their cluster: compare their R/F/M against
 * their CLUSTER's mean (not the overall mean) — that's what actually
 * distinguishes them from cluster-mates and ties them to the centroid.
 */
export function explainCustomer(
  customer: KmeansLabel,
  clusterTrait: ClusterTrait | undefined
): CustomerExplanation {
  const recency = customer.recencyDays;
  const frequency = customer.frequency;
  const monetary = customer.monetary;
  const cm = clusterTrait;

  const recencyReading = makeReading(
    "Recency",
    recency,
    cm?.meanRecency ?? recency,
    true,
    (v) => `${Math.round(v)} days since last order`,
    "lower"
  );
  const frequencyReading = makeReading(
    "Frequency",
    frequency,
    cm?.meanFrequency ?? frequency,
    false,
    (v) => `${Math.round(v)} orders`,
    "higher"
  );
  const monetaryReading = makeReading(
    "Monetary",
    monetary,
    cm?.meanMonetary ?? monetary,
    false,
    (v) => `${fmtNaira(v)} spent`,
    "higher"
  );

  const readings = [recencyReading, frequencyReading, monetaryReading];

  // Reason — pick the dimension with the largest |delta| vs the cluster mean.
  const strongest = [...readings].sort(
    (a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct)
  )[0];
  const reason = `In Cluster ${customer.cluster} because this customer ${strongest.phrase}.`;

  return {
    customerId: customer.customerId,
    cluster: customer.cluster,
    readings,
    reason,
  };
}

function makeReading(
  dimension: CustomerReading["dimension"],
  value: number,
  clusterMean: number,
  invert: boolean,
  format: (v: number) => string,
  goodDirection: "higher" | "lower"
): CustomerReading {
  const mean = clusterMean === 0 ? value : clusterMean;
  const rawDelta = mean !== 0 ? ((value - mean) / mean) * 100 : 0;

  // "Favourable" = the value is better than the cluster mean.
  //   - For non-inverted dims (frequency, monetary): higher value = better,
  //     so favourable when rawDelta > 0.
  //   - For inverted dims (recency): lower value = better (fewer days since
  //     last order = more recent), so favourable when rawDelta < 0.
  const favourable = invert ? rawDelta <= -AVERAGE_BAND_PCT : rawDelta >= AVERAGE_BAND_PCT;
  const unfavourable = invert ? rawDelta >= AVERAGE_BAND_PCT : rawDelta <= -AVERAGE_BAND_PCT;

  // Band, expressed in the *favourable* direction so tone rendering elsewhere
  // treats "higher band" as good regardless of dimension.
  let band: Band = "average";
  if (favourable) band = "higher";
  else if (unfavourable) band = "lower";
  void goodDirection; // kept for API stability; logic above replaces it

  let phrase: string;
  if (band === "average") {
    phrase =
      dimension === "Recency"
        ? `bought about as recently as the cluster average (${format(value)})`
        : `${dimension.toLowerCase()} is typical for the cluster (${format(value)})`;
  } else if (dimension === "Recency") {
    const mag = Math.abs(rawDelta) >= 30 ? "much " : "";
    phrase = favourable
      ? `purchased ${mag}more recently than the cluster average (${format(value)} vs ${format(clusterMean)})`
      : `has been dormant ${mag}longer than the cluster average (${format(value)} vs ${format(clusterMean)})`;
  } else {
    const mag = Math.abs(rawDelta) >= 30 ? "far " : "";
    const verb = dimension === "Monetary" ? "spends" : "buys";
    phrase = favourable
      ? `${mag}${verb} more than the cluster average (${format(value)} vs ${format(clusterMean)})`
      : `${mag}${verb} less than the cluster average (${format(value)} vs ${format(clusterMean)})`;
  }

  return {
    dimension,
    value: round2(value),
    clusterMean: round2(clusterMean),
    band,
    deltaPct: round2(rawDelta),
    phrase,
  };
}
