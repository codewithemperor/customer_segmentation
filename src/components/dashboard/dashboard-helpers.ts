"use client";

// Dashboard helpers for Phase 5 — Visualization Dashboard.
//
// Pure functions + shared types that flow from the persisted Phase 4 data
// (RfmRow[], RfmScoredLabel[], KmeansLabel[]) into the shapes the dashboard
// components consume. No data fetching here — each component owns its useQuery.
//
// This file is the single contract for the Phase 5 leaf components:
//   kpi-cards, segment-distribution, rfm-heatmap, cluster-scatter,
//   optimal-k-charts, customer-table.

import type {
  RfmRow,
  RfmScoredLabel,
  KmeansLabel,
} from "@/lib/segmentation/types";
import { SEGMENT_ORDER } from "@/lib/segmentation/rfmScorer";
import {
  SEGMENT_COLORS,
  CLUSTER_COLORS,
  fmtMoney,
} from "@/components/segmentation/segment-helpers";

// Re-export shared UI helpers so dashboard components import from one place.
export { SEGMENT_COLORS, CLUSTER_COLORS, fmtMoney };
export { SEGMENT_DESCRIPTIONS } from "@/lib/segmentation/rfmScorer";

// ---------------------------------------------------------------------------
// Merged customer row (RFM + K-Means joined by customerId)
// ---------------------------------------------------------------------------

/**
 * One row of the dashboard customer table. RFM scoring fields are null when
 * RFM scoring hasn't been run; cluster is null when K-Means hasn't been run.
 * recencyDays/frequency/monetary are always present (from the RFM table).
 */
export interface DashboardCustomerRow {
  customerId: string;
  recencyDays: number;
  frequency: number;
  monetary: number;
  // RFM quintile scoring (null if not run)
  r: number | null;
  f: number | null;
  m: number | null;
  score: string | null;
  segment: string | null;
  // K-Means cluster (null if not run)
  cluster: number | null;
}

/**
 * Merge RFM scored labels and K-Means labels into a single per-customer row.
 * Both label sets carry recency/frequency/monetary (from the same RFM table),
 * so we seed from whichever is present and fill in the other method's label.
 * Output is sorted by customerId for determinism.
 */
export function mergeCustomerRows(
  rfmLabels: RfmScoredLabel[] | null,
  kmeansLabels: KmeansLabel[] | null
): DashboardCustomerRow[] {
  const map = new Map<string, DashboardCustomerRow>();

  if (rfmLabels) {
    for (const l of rfmLabels) {
      map.set(l.customerId, {
        customerId: l.customerId,
        recencyDays: l.recencyDays,
        frequency: l.frequency,
        monetary: l.monetary,
        r: l.r,
        f: l.f,
        m: l.m,
        score: l.score,
        segment: l.segment,
        cluster: null,
      });
    }
  }

  if (kmeansLabels) {
    for (const l of kmeansLabels) {
      const existing = map.get(l.customerId);
      if (existing) {
        existing.cluster = l.cluster;
      } else {
        map.set(l.customerId, {
          customerId: l.customerId,
          recencyDays: l.recencyDays,
          frequency: l.frequency,
          monetary: l.monetary,
          r: null,
          f: null,
          m: null,
          score: null,
          segment: null,
          cluster: l.cluster,
        });
      }
    }
  }

  return [...map.values()].sort((a, b) =>
    a.customerId < b.customerId ? -1 : a.customerId > b.customerId ? 1 : 0
  );
}

// ---------------------------------------------------------------------------
// KPI cards
// ---------------------------------------------------------------------------

export interface DashboardKpis {
  totalCustomers: number;
  totalRevenue: number;
  avgRecency: number;
  avgFrequency: number;
  avgMonetary: number;
  activeSegments: number; // RFM segment count if available, else K-Means k
}

/**
 * Compute the 6 headline KPIs from the RFM table + whichever segmentation
 * has been run. `totalRevenue` = Σ monetary (sum of every customer's spend).
 */
export function computeKpis(
  rows: RfmRow[],
  rfmSegmentCount: number | null,
  kmeansK: number | null
): DashboardKpis {
  const n = rows.length;
  if (n === 0) {
    return {
      totalCustomers: 0,
      totalRevenue: 0,
      avgRecency: 0,
      avgFrequency: 0,
      avgMonetary: 0,
      activeSegments: 0,
    };
  }
  let totalRev = 0;
  let sumR = 0;
  let sumF = 0;
  let sumM = 0;
  for (const r of rows) {
    totalRev += r.monetary;
    sumR += r.recencyDays;
    sumF += r.frequency;
    sumM += r.monetary;
  }
  return {
    totalCustomers: n,
    totalRevenue: totalRev,
    avgRecency: sumR / n,
    avgFrequency: sumF / n,
    avgMonetary: sumM / n,
    activeSegments: rfmSegmentCount ?? kmeansK ?? 0,
  };
}

// ---------------------------------------------------------------------------
// RFM heatmap (segment × dimension)
// ---------------------------------------------------------------------------

/**
 * One cell of the RFM segment heatmap. Means are the raw per-segment averages;
 * normR/F/M are min-max normalized 0–1 across segments for color intensity.
 *
 * NOTE: recency is INVERTED in normalization (normR high = recent = good) so
 * that "better" segments (Champions) read as bright across all three columns,
 * matching the acceptance criterion "Champions row shows high R/F/M".
 */
export interface HeatmapCell {
  segment: string;
  count: number;
  meanRecency: number;
  meanFrequency: number;
  meanMonetary: number;
  normR: number;
  normF: number;
  normM: number;
}

export function buildHeatmapData(rfmLabels: RfmScoredLabel[]): HeatmapCell[] {
  if (rfmLabels.length === 0) return [];

  const groups = new Map<string, RfmScoredLabel[]>();
  for (const l of rfmLabels) {
    const arr = groups.get(l.segment);
    if (arr) arr.push(l);
    else groups.set(l.segment, [l]);
  }

  const cells: HeatmapCell[] = [];
  for (const [segment, members] of groups) {
    const n = members.length;
    const meanRecency = members.reduce((s, l) => s + l.recencyDays, 0) / n;
    const meanFrequency = members.reduce((s, l) => s + l.frequency, 0) / n;
    const meanMonetary = members.reduce((s, l) => s + l.monetary, 0) / n;
    cells.push({
      segment,
      count: n,
      meanRecency: round2(meanRecency),
      meanFrequency: round2(meanFrequency),
      meanMonetary: round2(meanMonetary),
      normR: 0,
      normF: 0,
      normM: 0,
    });
  }

  const recs = cells.map((c) => c.meanRecency);
  const freqs = cells.map((c) => c.meanFrequency);
  const mons = cells.map((c) => c.meanMonetary);
  const minR = Math.min(...recs);
  const maxR = Math.max(...recs);
  const minF = Math.min(...freqs);
  const maxF = Math.max(...freqs);
  const minM = Math.min(...mons);
  const maxM = Math.max(...mons);

  for (const c of cells) {
    // Inverted recency: smaller recencyDays → higher normR.
    c.normR = maxR > minR ? 1 - (c.meanRecency - minR) / (maxR - minR) : 0.5;
    c.normF = maxF > minF ? (c.meanFrequency - minF) / (maxF - minF) : 0.5;
    c.normM = maxM > minM ? (c.meanMonetary - minM) / (maxM - minM) : 0.5;
  }

  // Sort by canonical segment order (best → worst).
  cells.sort(
    (a, b) =>
      SEGMENT_ORDER.indexOf(a.segment as (typeof SEGMENT_ORDER)[number]) -
      SEGMENT_ORDER.indexOf(b.segment as (typeof SEGMENT_ORDER)[number])
  );

  return cells;
}

// ---------------------------------------------------------------------------
// Cluster scatter
// ---------------------------------------------------------------------------

/** One point in the cluster/segment scatter (R vs M, size = F). */
export interface ScatterPoint {
  customerId: string;
  recencyDays: number;
  frequency: number;
  monetary: number;
  segment: string | null;
  cluster: number | null;
  color: string;
}

/**
 * Build scatter points from merged rows, colored by the active method.
 * Returns a stable color per segment/cluster id.
 */
export function buildScatterPoints(
  rows: DashboardCustomerRow[],
  method: "rfm" | "kmeans"
): ScatterPoint[] {
  return rows.map((r) => {
    let color: string;
    if (method === "rfm") {
      color = r.segment ? SEGMENT_COLORS[r.segment] ?? "#64748b" : "#94a3b8";
    } else {
      color =
        r.cluster != null
          ? CLUSTER_COLORS[r.cluster % CLUSTER_COLORS.length]
          : "#94a3b8";
    }
    return {
      customerId: r.customerId,
      recencyDays: r.recencyDays,
      frequency: r.frequency,
      monetary: r.monetary,
      segment: r.segment,
      cluster: r.cluster,
      color,
    };
  });
}

// ---------------------------------------------------------------------------
// CSV export
// ---------------------------------------------------------------------------

/** Build a CSV string from the merged customer rows (all rows, not a page). */
export function buildCustomerCsv(rows: DashboardCustomerRow[]): string {
  const header = [
    "CustomerID",
    "RecencyDays",
    "Frequency",
    "Monetary",
    "RFM_R",
    "RFM_F",
    "RFM_M",
    "RFM_Score",
    "RFM_Segment",
    "KMeans_Cluster",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    const cells = [
      r.customerId,
      r.recencyDays,
      r.frequency,
      r.monetary.toFixed(2),
      r.r ?? "",
      r.f ?? "",
      r.m ?? "",
      r.score ?? "",
      r.segment ? escapeCsv(r.segment) : "",
      r.cluster ?? "",
    ];
    lines.push(cells.join(","));
  }
  return lines.join("\n");
}

function escapeCsv(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Trigger a client-side CSV download via a Blob URL. */
export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Small shared utilities
// ---------------------------------------------------------------------------

/** Stable color for a cluster id (0-indexed). */
export function clusterColor(cluster: number): string {
  return CLUSTER_COLORS[cluster % CLUSTER_COLORS.length];
}

/** Stable color for a named RFM segment. */
export function segmentColor(segment: string): string {
  return SEGMENT_COLORS[segment] ?? "#64748b";
}

function round2(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}
