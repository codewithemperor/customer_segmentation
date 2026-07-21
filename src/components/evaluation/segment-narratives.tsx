"use client";

// F6.3 — Segment Narratives panel.
//
// A responsive grid of per-segment cards. Each card shows:
//   • a colored dot (SEGMENT_COLORS) + the segment name + a count/pct badge
//   • a rule-based description (what this segment IS)
//   • a suggested marketing action (what to DO about it) — in a tinted box
//   • a mini stats row (mean R / F / M from the RFM segmentSummaries)
//
// Narratives come from `data.narratives` (rule-based, generated server-side in
// lib/segmentation/evaluation.ts). Mini stats come from
// `data.rfm.segmentSummaries`. They are joined by segment name via a
// Map<string, SegmentSummary> for O(1) lookup.
//
// Cards are sorted by canonical SEGMENT_ORDER (best → worst). Segments that
// aren't in SEGMENT_ORDER (shouldn't happen, but defensively) sort last,
// preserving their relative order.
//
// Data is fetched from GET /api/metrics?datasetId=X via TanStack Query using
// the shared queryKey ["evaluation", activeDatasetId]. Both evaluation
// components (metrics-panel + segment-narratives) use the SAME queryKey so
// TanStack Query dedupes the single /api/metrics request across both.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Button, Spinner } from "@heroui/react";
import { Sparkles, Inbox } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type {
  EvaluationApiResponse,
  SegmentNarrative,
  SegmentSummary,
} from "@/lib/segmentation/types";
import { SEGMENT_ORDER } from "@/lib/segmentation/rfmScorer";
import { segmentColor, fmtMoney } from "./evaluation-helpers";

/**
 * Segment Narratives panel — rule-based descriptions + suggested actions.
 */
export function SegmentNarratives() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);

  const { data, isLoading } = useQuery({
    queryKey: ["evaluation", activeDatasetId],
    queryFn: async () => {
      const res = await fetch(`/api/metrics?datasetId=${activeDatasetId}`);
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load segment narratives");
      }
      return (await res.json()) as EvaluationApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  // Build a Map<segmentName, SegmentSummary> for O(1) stats lookup, then sort
  // the narratives by canonical SEGMENT_ORDER (unknown segments go last).
  const sortedNarratives = useMemo(() => {
    if (!data?.narratives) return [] as SegmentNarrative[];

    // O(1) lookup of mean R/F/M by segment name.
    const summaryMap = new Map<string, SegmentSummary>();
    for (const s of data.rfm?.segmentSummaries ?? []) {
      summaryMap.set(s.segment, s);
    }

    // Canonical position lookup. Unknown segments get Infinity so they sort
    // last, preserving their relative order via a stable comparator.
    const orderIndex = new Map<string, number>();
    SEGMENT_ORDER.forEach((seg, i) => orderIndex.set(seg, i));

    const indexed = data.narratives.map((n, originalIdx) => ({
      narrative: n,
      originalIdx,
      order: orderIndex.has(n.segment) ? orderIndex.get(n.segment)! : Infinity,
    }));

    // Array.prototype.sort is stable in modern engines (V8 ≥ Node 10).
    indexed.sort((a, b) => a.order - b.order || a.originalIdx - b.originalIdx);

    return indexed.map((x) => ({
      narrative: x.narrative,
      summary: summaryMap.get(x.narrative.segment) ?? null,
    }));
  }, [data]);

  // --- Empty-state guards ---------------------------------------------------

  // No active dataset.
  if (!activeDatasetId) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to see segment narratives.
          </p>
        </Card.Content>
      </Card>
    );
  }

  // Loading.
  if (isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Header className="px-6 pt-6 pb-2">
          <Card.Title className="text-base font-semibold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Segment Narratives
          </Card.Title>
        </Card.Header>
        <Card.Content className="px-6 pb-6 pt-2">
          <div className="flex items-center justify-center py-16 gap-2 text-sm text-default-500">
            <Spinner size="sm" /> Loading…
          </div>
        </Card.Content>
      </Card>
    );
  }

  // 404 — nothing computed yet.
  if (!data) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Run RFM Scoring in the Segmentation section to generate segment
            narratives.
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

  // Data present but no narratives (RFM not run).
  if (data.narratives.length === 0) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Run RFM Scoring in the Segmentation section to generate segment
            narratives.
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

  // --- Render ---------------------------------------------------------------

  return (
    <Card className="border border-default-200">
      <Card.Header className="px-6 pt-6 pb-2">
        <Card.Title className="text-base font-semibold flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          Segment Narratives
        </Card.Title>
        <Card.Description className="text-sm text-default-500">
          Rule-based descriptions and suggested marketing actions per RFM
          segment.
        </Card.Description>
      </Card.Header>

      <Card.Content className="px-6 pb-6 pt-2">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedNarratives.map(({ narrative, summary }) => {
            const color = segmentColor(narrative.segment);
            const hasStats = !!summary;
            return (
              <div
                key={narrative.segment}
                className="rounded-lg border border-default-200 bg-background p-4 flex flex-col gap-3"
              >
                {/* Header: colored dot + name + count badge */}
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: color }}
                    aria-hidden
                  />
                  <span className="font-medium text-default-800 flex-1 truncate">
                    {narrative.segment}
                  </span>
                  {hasStats && (
                    <span className="shrink-0 rounded bg-default-100 px-1.5 py-0.5 text-[11px] tabular-nums text-default-600">
                      {summary!.count} · {summary!.pct.toFixed(1)}%
                    </span>
                  )}
                </div>

                {/* Description */}
                <div className="flex flex-col gap-1">
                  <p className="text-xs uppercase tracking-wide text-default-400">
                    Description
                  </p>
                  <p className="text-sm text-default-700 leading-snug">
                    {narrative.description}
                  </p>
                </div>

                {/* Suggested action (tinted box) */}
                <div className="flex flex-col gap-1">
                  <p className="text-xs uppercase tracking-wide text-default-400">
                    Suggested action
                  </p>
                  <div className="bg-primary/5 border border-primary/20 rounded-md p-2">
                    <p className="text-sm text-default-700 leading-snug">
                      {narrative.action}
                    </p>
                  </div>
                </div>

                {/* Mini stats row */}
                <p className="text-xs text-default-400 tabular-nums">
                  {hasStats
                    ? `Mean R ${summary!.meanRecency}d · F ${summary!.meanFrequency} · M £${fmtMoney(
                        summary!.meanMonetary
                      )}`
                    : "—"}
                </p>
              </div>
            );
          })}
        </div>
      </Card.Content>
    </Card>
  );
}
