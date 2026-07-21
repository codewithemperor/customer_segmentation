"use client";

// Phase 5 — Visualization Dashboard section.
//
// Top-level container that composes the six dashboard leaf components
// (KPI cards, segment distribution, RFM heatmap, cluster scatter,
// optimal-k charts, customer table). Each leaf component owns its own
// data fetching + empty/loading states; this container drives the
// high-level empty states (no dataset, no RFM yet).

import { useQuery } from "@tanstack/react-query";
import { Card, Button } from "@heroui/react";
import { LayoutDashboard, Database, Scissors, ArrowRight } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type { RfmApiResponse } from "@/lib/segmentation/types";
import { ErrorRetryCard } from "@/components/common/query-state";
import { KpiCards } from "./kpi-cards";
import { SegmentDistribution } from "./segment-distribution";
import { RfmHeatmap } from "./rfm-heatmap";
import { ClusterScatter } from "./cluster-scatter";
import { OptimalKCharts } from "./optimal-k-charts";
import { CustomerTable } from "./customer-table";

/** Dashboard section — the Phase 5 visualization dashboard. */
export function DashboardSection() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const setSection = useAppStore((s) => s.setSection);

  // Check whether the RFM table exists for the active dataset. This drives
  // the "run preprocessing first" CTA — if there's no RFM table, none of
  // the dashboard components have anything to show.
  const {
    data: rfmData,
    isLoading: rfmLoading,
    isError: rfmIsError,
    refetch: rfmRefetch,
  } = useQuery({
    queryKey: ["rfm", activeDatasetId],
    queryFn: async () => {
      const res = await fetch(`/api/rfm?datasetId=${activeDatasetId}`);
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load RFM data");
      }
      return (await res.json()) as RfmApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  const hasRfm = !!rfmData && rfmData.rows.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <LayoutDashboard className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-default-500">
            KPIs, segment distribution, RFM heatmap, cluster scatter, optimal-k
            diagnostics, and the master customer table — Phases 1–5 complete.
          </p>
        </div>
      </div>

      {/* No active dataset */}
      {!activeDatasetId && (
        <Card className="border border-warning/40 bg-warning-5">
          <Card.Content className="flex flex-col sm:flex-row items-start sm:items-center gap-3 py-5 px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/15 text-warning">
              <Database className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-default-800">
                No active dataset
              </p>
              <p className="text-xs text-default-500">
                Load the sample or upload a CSV in the Datasets section, then
                run preprocessing + segmentation to populate this dashboard.
              </p>
            </div>
            <Button
              size="sm"
              variant="flat"
              color="primary"
              onPress={() => setSection("datasets")}
              endContent={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Go to Datasets
            </Button>
          </Card.Content>
        </Card>
      )}

      {/* Error state — /api/rfm failed after retries (F7.1) */}
      {activeDatasetId && rfmIsError && (
        <ErrorRetryCard
          onRetry={() => rfmRefetch()}
          message="Couldn't load the RFM table. Try again."
        />
      )}

      {/* Active dataset but RFM not yet computed (404, not error) */}
      {activeDatasetId && !rfmLoading && !hasRfm && !rfmIsError && (
        <Card className="border border-warning/40 bg-warning-5">
          <Card.Content className="flex flex-col sm:flex-row items-start sm:items-center gap-3 py-5 px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/15 text-warning">
              <Scissors className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-default-800">
                Preprocessing hasn&apos;t been run yet
              </p>
              <p className="text-xs text-default-500">
                The dashboard needs an RFM table. Head to the Segmentation
                section to clean the data and compute RFM, then run RFM scoring
                and/or K-Means to unlock every chart below.
              </p>
            </div>
            <Button
              size="sm"
              variant="flat"
              color="primary"
              onPress={() => setSection("segmentation")}
              endContent={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Go to Segmentation
            </Button>
          </Card.Content>
        </Card>
      )}

      {/* Active dataset + RFM present → full dashboard */}
      {activeDatasetId && hasRfm && (
        <>
          <KpiCards />
          <SegmentDistribution />
          <RfmHeatmap />
          <ClusterScatter />
          <OptimalKCharts />
          <CustomerTable />
        </>
      )}
    </div>
  );
}
