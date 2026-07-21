"use client";

// Shared UI helpers for the segmentation views.
//
// Segment color palette (slate/teal/amber — no indigo/blue per project rules)
// and cluster color palette for K-Means.

import type { RfmScoredLabel, KmeansLabel } from "@/lib/segmentation/types";
import { SEGMENT_ORDER } from "@/lib/segmentation/rfmScorer";

/** Stable color for each named RFM segment. */
export const SEGMENT_COLORS: Record<string, string> = {
  Champions: "#0d9488", // teal-600
  Loyal: "#0f766e", // teal-700
  "Potential Loyalist": "#0891b2", // cyan-600
  "New Customers": "#65a30d", // lime-600
  Promising: "#84cc16", // lime-500
  "Need Attention": "#ca8a04", // yellow-600
  "About to Sleep": "#d97706", // amber-600
  "At Risk": "#ea580c", // orange-600
  "Cannot Lose Them": "#dc2626", // red-600
  Hibernating: "#9f1239", // rose-800
  Lost: "#7f1d1d", // red-900
};

/** Cluster color palette (used for k=2..10). */
export const CLUSTER_COLORS = [
  "#0d9488", // teal
  "#ca8a04", // yellow
  "#9333ea", // purple
  "#ea580c", // orange
  "#65a30d", // lime
  "#0891b2", // cyan
  "#dc2626", // red
  "#7c3aed", // violet
  "#d97706", // amber
  "#475569", // slate
];

/** Format a £ value with 2 decimals. */
export function fmtMoney(n: number): string {
  return n.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Build segment distribution data sorted by canonical order. */
export function buildSegmentDistribution(
  labels: RfmScoredLabel[]
): { segment: string; count: number; pct: number; color: string }[] {
  const counts: Record<string, number> = {};
  for (const l of labels) {
    counts[l.segment] = (counts[l.segment] ?? 0) + 1;
  }
  const total = labels.length;
  return SEGMENT_ORDER.filter((s) => counts[s] > 0).map((segment) => ({
    segment,
    count: counts[segment] ?? 0,
    pct: total > 0 ? (counts[segment] / total) * 100 : 0,
    color: SEGMENT_COLORS[segment] ?? "#64748b",
  }));
}

/** Build cluster distribution data for K-Means. */
export function buildClusterDistribution(
  labels: KmeansLabel[]
): { cluster: number; count: number; pct: number; color: string }[] {
  const counts: Record<number, number> = {};
  for (const l of labels) {
    counts[l.cluster] = (counts[l.cluster] ?? 0) + 1;
  }
  const total = labels.length;
  return Object.keys(counts)
    .map(Number)
    .sort((a, b) => a - b)
    .map((cluster) => ({
      cluster,
      count: counts[cluster] ?? 0,
      pct: total > 0 ? (counts[cluster] / total) * 100 : 0,
      color: CLUSTER_COLORS[cluster % CLUSTER_COLORS.length],
    }));
}
