"use client";

// Phase 6 — Evaluation & Comparison section container.
//
// Top-level container that composes the three Phase 6 leaf components
// (MetricsPanel, ComparisonView, SegmentNarratives). Each leaf component
// owns its own data fetching (their useQuery shares the
// ["evaluation", activeDatasetId] queryKey so TanStack dedupes). This
// container's own fetch is ONLY for the high-level empty states + the
// JSON report export button (F6.4).

import { useQuery } from "@tanstack/react-query";
import { Card, Button, toast } from "@heroui/react";
import { Gauge, Database, Scissors, Download, ArrowRight } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type { EvaluationApiResponse } from "@/lib/segmentation/types";
import { ErrorRetryCard } from "@/components/common/query-state";
import {
  downloadJson,
  buildReportFilename,
  buildReport,
} from "./evaluation-helpers";
import { MetricsPanel } from "./metrics-panel";
import { ComparisonView } from "./comparison-view";
import { SegmentNarratives } from "./segment-narratives";

/** Evaluation section — Phase 6 container. */
export function EvaluationSection() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const setSection = useAppStore((s) => s.setSection);

  // Drive the high-level empty states + the export button.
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

  const hasAny = !!data && (!!data.rfm || !!data.kmeans);

  // --- F6.4 — Export Report -------------------------------------------------
  function handleExport() {
    if (!data) return;
    try {
      const filename = buildReportFilename(activeDatasetId ?? "unknown");
      const report = buildReport(data);
      downloadJson(filename, report);
      toast.success("Evaluation report exported");
    } catch {
      toast.error("Failed to export evaluation report");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Gauge className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Evaluation &amp; Comparison
            </h1>
            <p className="text-sm text-default-500">
              Intrinsic metrics, method comparison, crossover matrix, and
              segment narratives — Phase 6.
            </p>
          </div>
        </div>

        {/* Export Report button — only when there's something to export */}
        {activeDatasetId && hasAny && (
          <Button
            color="primary"
            variant="flat"
            size="sm"
            startContent={<Download className="h-3.5 w-3.5" />}
            onPress={handleExport}
          >
            Export Report
          </Button>
        )}
      </div>

      {/* Empty state 1 — no active dataset */}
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
                run segmentation to populate this view.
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

      {/* Error state — /api/metrics failed after retries (F7.1) */}
      {activeDatasetId && isError && (
        <ErrorRetryCard
          onRetry={() => refetch()}
          message="Couldn't load evaluation metrics. Try again."
        />
      )}

      {/* Empty state 2 — active dataset but no metrics (404, not error) */}
      {activeDatasetId && !isLoading && !data && !isError && (
        <Card className="border border-warning/40 bg-warning-5">
          <Card.Content className="flex flex-col sm:flex-row items-start sm:items-center gap-3 py-5 px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/15 text-warning">
              <Scissors className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-default-800">
                Segmentation hasn&apos;t been run yet
              </p>
              <p className="text-xs text-default-500">
                The evaluation view needs RFM scoring and/or K-Means results.
                Head to the Segmentation section to run them.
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

      {/* Empty state 3 — metrics exist but neither rfm nor kmeans */}
      {activeDatasetId && data && !data.rfm && !data.kmeans && (
        <Card className="border border-warning/40 bg-warning-5">
          <Card.Content className="flex flex-col sm:flex-row items-start sm:items-center gap-3 py-5 px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/15 text-warning">
              <Scissors className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-default-800">
                No segmentation results found
              </p>
              <p className="text-xs text-default-500">
                The evaluation view needs RFM scoring and/or K-Means results.
                Head to the Segmentation section to run them.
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

      {/* Main render — at least one method ran */}
      {activeDatasetId && hasAny && (
        <>
          <MetricsPanel />
          <ComparisonView />
          <SegmentNarratives />
        </>
      )}
    </div>
  );
}
