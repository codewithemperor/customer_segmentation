"use client";

// F6.1 — Evaluation Metrics panel.
//
// Two stacked sub-sections inside a single HeroUI v2 Card:
//   A) K-Means Intrinsic Metrics — 4 metric cards (Inertia / Silhouette /
//      Davies-Bouldin / Calinski-Harabasz) + a k & cluster-sizes summary line.
//   B) Segment Balance — a 2-row table (RFM + K-Means) showing entropy,
//      normalized entropy, Gini, and a qualitative Balance Tag.
//
// Data is fetched from GET /api/metrics?datasetId=X via TanStack Query using
// the shared queryKey ["evaluation", activeDatasetId]. Both evaluation
// components (metrics-panel + segment-narratives) use the SAME queryKey so
// TanStack Query dedupes the single /api/metrics request across both.
//
// All formatting / balance interpretation comes from the shared contract in
// evaluation-helpers.ts (fmtMetric, fmtBalance, buildBalanceRow,
// balanceToneClass). No data-fetching logic lives in the helpers — each
// component owns its own useQuery.

import { useQuery } from "@tanstack/react-query";
import { Card, Button } from "@heroui/react";
import { Gauge, Inbox } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type { EvaluationApiResponse } from "@/lib/segmentation/types";
import {
  fmtMetric,
  fmtBalance,
  buildBalanceRow,
  balanceToneClass,
} from "./evaluation-helpers";
import { ErrorRetryCard, SkeletonCard } from "@/components/common/query-state";

/**
 * Silhouette colour thresholds.
 *  ≥ 0.50 → green (good structure)
 *  ≥ 0.25 → amber (weak structure)
 *  <  0.25 → red  (likely no real structure)
 */
function silhouetteColorClass(value: number): string {
  if (!Number.isFinite(value)) return "text-default-800";
  if (value >= 0.5) return "text-success";
  if (value >= 0.25) return "text-warning";
  return "text-danger";
}

/** Render a single metric sub-card. */
function MetricCard({
  label,
  value,
  hint,
  valueClassName,
}: {
  label: string;
  value: string;
  hint: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-lg border border-default-200 bg-background p-4 flex flex-col gap-1">
      <p className="text-xs uppercase tracking-wide text-default-400">
        {label}
      </p>
      <p
        className={`text-xl font-semibold tabular-nums leading-tight ${
          valueClassName ?? "text-default-800"
        }`}
      >
        {value}
      </p>
      <p className="text-[11px] text-default-400 leading-snug">{hint}</p>
    </div>
  );
}

/**
 * Evaluation Metrics panel — K-Means intrinsic metrics + segment balance.
 */
export function MetricsPanel() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["evaluation", activeDatasetId],
    queryFn: async () => {
      const res = await fetch(`/api/metrics?datasetId=${activeDatasetId}`);
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load evaluation metrics");
      }
      return (await res.json()) as EvaluationApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  // --- Empty-state guards ---------------------------------------------------

  // No active dataset.
  if (!activeDatasetId) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to see evaluation metrics.
          </p>
        </Card.Content>
      </Card>
    );
  }

  // Final error state — TanStack Query's `retry: 1` (providers.tsx) has
  // already exhausted. Rendered BEFORE the loading guard so a final error
  // doesn't get masked by the spinner.
  if (isError) {
    return (
      <ErrorRetryCard
        onRetry={() => refetch()}
        message="Couldn't load evaluation metrics. Try again."
      />
    );
  }

  // Loading — skeleton (nicer than a bare Spinner).
  if (isLoading) {
    return <SkeletonCard />;
  }

  // 404 — no RFM table and no segment results persisted yet.
  if (!data) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Run preprocessing + segmentation in the Segmentation section first.
          </p>
          <Button
            color="primary"
            variant="flat"
            size="sm"
            onPress={() => useAppStore.getState().setSection("segmentation")}
          >
            Go to Segmentation
          </Button>
        </Card.Content>
      </Card>
    );
  }

  // Data present but neither method has been run yet.
  if (!data.rfm && !data.kmeans) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            No segmentation results yet. Run RFM Scoring or K-Means in the
            Segmentation section.
          </p>
          <Button
            color="primary"
            variant="flat"
            size="sm"
            onPress={() => useAppStore.getState().setSection("segmentation")}
          >
            Go to Segmentation
          </Button>
        </Card.Content>
      </Card>
    );
  }

  // --- Derived render data --------------------------------------------------

  const kmeans = data.kmeans;
  const metrics = kmeans?.metrics ?? null;

  const rfmRow = buildBalanceRow("RFM", data.rfm?.balance ?? null);
  const kmeansRow = buildBalanceRow(
    "K-Means",
    kmeans?.metrics.balance ?? null
  );

  const rows = [rfmRow, kmeansRow];

  // --- Render ---------------------------------------------------------------

  return (
    <Card className="border border-default-200">
      <Card.Header className="px-6 pt-6 pb-2">
        <Card.Title className="text-base font-semibold flex items-center gap-2">
          <Gauge className="h-4 w-4 text-primary" />
          Evaluation Metrics
        </Card.Title>
        <Card.Description className="text-sm text-default-500">
          Intrinsic clustering quality (K-Means) and segment-size balance for
          both methods.
        </Card.Description>
      </Card.Header>

      <Card.Content className="px-6 pb-6 pt-2 flex flex-col gap-6">
        {/* --- Section A — K-Means Intrinsic Metrics ----------------------- */}
        {kmeans && metrics && (
          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-default-700">
                K-Means Intrinsic Metrics
              </h3>
              <span className="text-[11px] text-default-400">
                {kmeans.k}-means on {kmeans.totalCustomers.toLocaleString()}{" "}
                customers
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <MetricCard
                label="Inertia (WCSS)"
                value={fmtMetric(metrics.inertia)}
                hint="Σ dist² to centroid · lower = tighter"
              />
              <MetricCard
                label="Silhouette"
                value={fmtMetric(metrics.silhouette)}
                hint="−1 to 1 · higher = better"
                valueClassName={silhouetteColorClass(metrics.silhouette)}
              />
              <MetricCard
                label="Davies-Bouldin"
                value={fmtMetric(metrics.daviesBouldin)}
                hint="lower = better"
              />
              <MetricCard
                label="Calinski-Harabasz"
                value={fmtMetric(metrics.calinskiHarabasz)}
                hint="higher = better"
              />
            </div>

            <p className="text-xs text-default-400">
              k = {kmeans.k} · {kmeans.totalCustomers.toLocaleString()}{" "}
              customers · {metrics.clusterSizes.length} clusters (sizes:{" "}
              {metrics.clusterSizes.join(", ")})
            </p>
          </section>
        )}

        {/* --- Section B — Segment Balance ---------------------------------- */}
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-default-700">
            Segment Balance
          </h3>

          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-default-400">
                  <th className="px-3 py-2 text-left font-medium">Method</th>
                  <th className="px-3 py-2 text-right font-medium">Entropy</th>
                  <th className="px-3 py-2 text-right font-medium">
                    Norm. Entropy
                  </th>
                  <th className="px-3 py-2 text-right font-medium">Gini</th>
                  <th className="px-3 py-2 text-center font-medium">
                    Balance
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.label}
                    className="border-t border-default-100"
                  >
                    <td className="px-3 py-2 font-medium text-default-700">
                      {row.label}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-default-600">
                      {Number.isFinite(row.entropy)
                        ? fmtBalance(row.entropy)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-default-600">
                      {Number.isFinite(row.normalizedEntropy)
                        ? fmtBalance(row.normalizedEntropy)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-default-600">
                      {Number.isFinite(row.gini)
                        ? fmtBalance(row.gini)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${balanceToneClass(
                          row.tone
                        )}`}
                      >
                        {row.toneText}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-default-400">
            Entropy &amp; Gini measure segment-size balance. 1 = perfectly
            balanced, 0 = all in one bin.
          </p>
        </section>
      </Card.Content>
    </Card>
  );
}
