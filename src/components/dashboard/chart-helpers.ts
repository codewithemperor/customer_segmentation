"use client";

// Chart/color helpers for the dashboard workflow views.
//
// These previously lived in src/components/segmentation/segment-helpers.ts,
// but that folder was removed when the segmentation/evaluation tabs were
// folded into the dashboard. The K-Means cluster palette + money formatter
// are reused across segmentation-result and evaluation-view, so they live
// here now.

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

/** Format a value with 2 decimals (no currency symbol). */
export function fmtMoney(n: number): string {
  return n.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Format a value as Nigerian Naira with the ₦ symbol.
 * Uses en-NG locale for digit grouping, e.g. ₦1,234.56.
 */
export function fmtNaira(n: number): string {
  return "₦" + fmtMoney(n);
}

/** Stable color for a cluster id (0-indexed). */
export function clusterColor(cluster: number): string {
  return CLUSTER_COLORS[cluster % CLUSTER_COLORS.length];
}
