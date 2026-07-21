"use client";

// Shared helpers for the Phase 6 evaluation components.
//
// Pure formatting + display helpers consumed by metrics-panel,
// segment-narratives, comparison-view, and evaluation-section. No data
// fetching here — each component owns its own useQuery.
//
// This file is the single contract for the Phase 6 leaf components so they
// can be built in parallel without stepping on each other.

import type {
  EvaluationApiResponse,
  SegmentBalance,
} from "@/lib/segmentation/types";
import {
  SEGMENT_COLORS,
  CLUSTER_COLORS,
  fmtMoney,
} from "@/components/segmentation/segment-helpers";

// Re-export shared palettes + money formatter so evaluation components import
// from one place (mirrors the dashboard-helpers pattern from Phase 5).
export { SEGMENT_COLORS, CLUSTER_COLORS, fmtMoney };

/** Stable color for a named RFM segment. */
export function segmentColor(segment: string): string {
  return SEGMENT_COLORS[segment] ?? "#64748b";
}

/** Stable color for a cluster id (0-indexed). */
export function clusterColor(cluster: number): string {
  return CLUSTER_COLORS[cluster % CLUSTER_COLORS.length];
}

// ---------------------------------------------------------------------------
// Metric formatting
// ---------------------------------------------------------------------------

/** Format a metric value with the right precision for its magnitude. */
export function fmtMetric(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 10000) return value.toLocaleString("en-GB", { maximumFractionDigits: 0 });
  if (abs >= 100) return value.toFixed(1);
  if (abs >= 1) return value.toFixed(2);
  return value.toFixed(4);
}

/** Format a balance metric (entropy / gini) to a 0–1 style string. */
export function fmtBalance(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(3);
}

/**
 * Qualitative label for a normalized-entropy value (0–1).
 * 1 = perfectly balanced, 0 = all in one bin.
 */
export function balanceLabel(normEntropy: number): {
  text: string;
  tone: "good" | "warn" | "bad";
} {
  if (!Number.isFinite(normEntropy)) return { text: "—", tone: "warn" };
  if (normEntropy >= 0.85) return { text: "Well balanced", tone: "good" };
  if (normEntropy >= 0.6) return { text: "Moderately balanced", tone: "warn" };
  return { text: "Imbalanced", tone: "bad" };
}

/** Tone color classes for a balance label. */
export function balanceToneClass(tone: "good" | "warn" | "bad"): string {
  switch (tone) {
    case "good":
      return "bg-success/10 text-success";
    case "warn":
      return "bg-warning/15 text-warning";
    case "bad":
      return "bg-danger/10 text-danger";
  }
}

// ---------------------------------------------------------------------------
// Balance interpretation (shared by metrics-panel + comparison-view)
// ---------------------------------------------------------------------------

/** Render-ready balance row: label + 3 values + qualitative tag. */
export interface BalanceRow {
  label: string;
  entropy: number;
  normalizedEntropy: number;
  gini: number;
  tone: "good" | "warn" | "bad";
  toneText: string;
}

/** Build a BalanceRow from a SegmentBalance (or null → "not run"). */
export function buildBalanceRow(
  label: string,
  balance: SegmentBalance | null
): BalanceRow {
  if (!balance) {
    return {
      label,
      entropy: NaN,
      normalizedEntropy: NaN,
      gini: NaN,
      tone: "warn",
      toneText: "Not run",
    };
  }
  const tag = balanceLabel(balance.normalizedEntropy);
  return {
    label,
    entropy: balance.entropy,
    normalizedEntropy: balance.normalizedEntropy,
    gini: balance.gini,
    tone: tag.tone,
    toneText: tag.text,
  };
}

// ---------------------------------------------------------------------------
// JSON report export (F6.4)
// ---------------------------------------------------------------------------

/** Trigger a client-side JSON file download via a Blob URL. */
export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Build a timestamped filename for the evaluation report export. */
export function buildReportFilename(datasetId: string): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  const shortId = datasetId.slice(-8);
  return `evaluation-report-${shortId}-${stamp}.json`;
}

/** Curate the public report object (drops nothing — the API response IS the report). */
export function buildReport(
  response: EvaluationApiResponse,
  datasetName?: string
): Record<string, unknown> {
  return {
    schema: "customer-segmentation-evaluation-report/v1",
    generatedAt: response.computedAt,
    dataset: {
      id: response.datasetId,
      name: datasetName ?? null,
    },
    rfm: response.rfm,
    kmeans: response.kmeans,
    crossover: response.crossover,
    narratives: response.narratives,
  };
}
