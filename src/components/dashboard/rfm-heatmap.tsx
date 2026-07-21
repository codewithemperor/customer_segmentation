"use client";

// F5.3 — RFM segment × dimension heatmap.
//
// A custom HTML table (not recharts) where each row is a segment and the
// Recency / Frequency / Monetary columns are colored cells. Color intensity
// is a teal scale (teal-50 → teal-600) on the min-max normalized dimension
// value across segments. Recency is INVERTED by buildHeatmapData so that
// "recent" reads as bright — Champions should glow across all three columns.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Button, Spinner } from "@heroui/react";
import { Inbox } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type {
  SegmentResultApiResponse,
  RfmScoredLabel,
} from "@/lib/segmentation/types";
import {
  buildHeatmapData,
  segmentColor,
  fmtMoney,
  type HeatmapCell,
} from "./dashboard-helpers";

/**
 * Map a 0–1 normalized value to a teal scale (teal-50 → teal-600).
 * Linear interpolation between rgb(240,253,250) and rgb(13,148,136).
 */
function heatColor(norm: number): string {
  const t = Math.max(0, Math.min(1, norm));
  const r = Math.round(240 + (13 - 240) * t);
  const g = Math.round(253 + (148 - 253) * t);
  const b = Math.round(250 + (136 - 250) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Text color for a colored cell — white on dark, slate-900 on light. */
function textColorFor(norm: number): string {
  return norm > 0.55 ? "#ffffff" : "#0f172a";
}

/**
 * RFM segment heatmap: rows = segments, columns = mean R / F / M (colored
 * by normalized value, recency inverted) + a Count column.
 */
export function RfmHeatmap() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);

  const { data, isLoading } = useQuery({
    queryKey: ["segment-result", activeDatasetId, "rfm"],
    queryFn: async () => {
      const res = await fetch(
        `/api/segments?datasetId=${activeDatasetId}&method=rfm`
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load RFM segments");
      }
      return (await res.json()) as SegmentResultApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  const labels = (data?.labels as RfmScoredLabel[] | undefined) ?? [];

  const heatmap = useMemo(() => buildHeatmapData(labels), [labels]);

  if (!activeDatasetId) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to see the RFM heatmap.
          </p>
        </Card.Content>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Header className="px-6 pt-6 pb-2">
          <Card.Title className="text-base font-semibold">
            RFM Segment Heatmap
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

  if (!data) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Run RFM Scoring in the Segmentation section first.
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

  if (heatmap.length === 0) {
    return (
      <Card className="border border-default-200">
        <Card.Header className="px-6 pt-6 pb-2">
          <Card.Title className="text-base font-semibold">
            RFM Segment Heatmap
          </Card.Title>
        </Card.Header>
        <Card.Content className="px-6 pb-6 pt-2">
          <p className="text-sm text-default-500 py-8 text-center">
            No segment data.
          </p>
        </Card.Content>
      </Card>
    );
  }

  return (
    <Card className="border border-default-200">
      <Card.Header className="px-6 pt-6 pb-2">
        <Card.Title className="text-base font-semibold">
          RFM Segment Heatmap
        </Card.Title>
        <Card.Description className="text-sm text-default-500">
          Mean Recency / Frequency / Monetary per segment. Darker = stronger.
          (Recency inverted so recent = dark.)
        </Card.Description>
      </Card.Header>
      <Card.Content className="px-6 pb-6 pt-2">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-default-400">
                <th className="px-3 py-2 text-left font-medium">Segment</th>
                <th className="px-3 py-2 text-center font-medium">Recency</th>
                <th className="px-3 py-2 text-center font-medium">Frequency</th>
                <th className="px-3 py-2 text-center font-medium">Monetary</th>
                <th className="px-3 py-2 text-right font-medium">Count</th>
              </tr>
            </thead>
            <tbody>
              {heatmap.map((cell: HeatmapCell) => {
                const dotColor = segmentColor(cell.segment);
                const tip = `${cell.segment} · ${cell.meanRecency}d / ${cell.meanFrequency} / £${fmtMoney(cell.meanMonetary)} · ${cell.count} customers`;
                return (
                  <tr key={cell.segment} className="border-t border-default-100">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                        <span className="font-medium text-default-700">
                          {cell.segment}
                        </span>
                      </span>
                    </td>
                    <td
                      className="px-3 py-2.5 text-center font-medium tabular-nums rounded-md"
                      style={{
                        backgroundColor: heatColor(cell.normR),
                        color: textColorFor(cell.normR),
                      }}
                      title={tip}
                    >
                      {cell.meanRecency}d
                    </td>
                    <td
                      className="px-3 py-2.5 text-center font-medium tabular-nums rounded-md"
                      style={{
                        backgroundColor: heatColor(cell.normF),
                        color: textColorFor(cell.normF),
                      }}
                      title={tip}
                    >
                      {cell.meanFrequency}
                    </td>
                    <td
                      className="px-3 py-2.5 text-center font-medium tabular-nums rounded-md"
                      style={{
                        backgroundColor: heatColor(cell.normM),
                        color: textColorFor(cell.normM),
                      }}
                      title={tip}
                    >
                      £{fmtMoney(cell.meanMonetary)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-default-500">
                      {cell.count.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card.Content>
    </Card>
  );
}
