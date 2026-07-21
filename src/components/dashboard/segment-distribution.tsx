"use client";

// F5.2 — Segment distribution chart with RFM / K-Means toggle.
//
// Horizontal bar chart of how many customers fall in each segment (RFM) or
// cluster (K-Means). The active method is shared via the Zustand store so
// other dashboard components stay in sync. The toggle is always visible so
// the user can switch back from a method that hasn't been run yet.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Button, Spinner } from "@heroui/react";
import { Inbox } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { useAppStore } from "@/stores/app-store";
import type {
  SegmentResultApiResponse,
  RfmScoredLabel,
  KmeansLabel,
} from "@/lib/segmentation/types";
import {
  buildSegmentDistribution,
  buildClusterDistribution,
} from "@/components/segmentation/segment-helpers";
import { SEGMENT_DESCRIPTIONS } from "./dashboard-helpers";

/**
 * Horizontal bar chart of segment / cluster distribution. Reads the active
 * method from the Zustand store; the toggle stays visible even when the
 * selected method has no data so the user can switch back.
 */
export function SegmentDistribution() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const activeMethod = useAppStore((s) => s.activeMethod);
  const setActiveMethod = useAppStore((s) => s.setActiveMethod);

  const rfmQuery = useQuery({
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

  const kmeansQuery = useQuery({
    queryKey: ["segment-result", activeDatasetId, "kmeans"],
    queryFn: async () => {
      const res = await fetch(
        `/api/segments?datasetId=${activeDatasetId}&method=kmeans`
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load K-Means segments");
      }
      return (await res.json()) as SegmentResultApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  const rfmLabels = (rfmQuery.data?.labels as RfmScoredLabel[] | undefined) ?? [];
  const kmeansLabels = (kmeansQuery.data?.labels as KmeansLabel[] | undefined) ?? [];

  const rfmDist = useMemo(() => buildSegmentDistribution(rfmLabels), [rfmLabels]);
  const kmeansDist = useMemo(
    () => buildClusterDistribution(kmeansLabels),
    [kmeansLabels]
  );

  // --- Empty-state guards ---------------------------------------------------

  if (!activeDatasetId) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to see the segment distribution.
          </p>
        </Card.Content>
      </Card>
    );
  }

  const activeQuery = activeMethod === "rfm" ? rfmQuery : kmeansQuery;
  const isLoading = activeQuery.isLoading;
  const hasData =
    activeMethod === "rfm" ? rfmDist.length > 0 : kmeansDist.length > 0;

  // Chart data + helpers per method so the render block below stays uniform.
  const dist =
    activeMethod === "rfm"
      ? rfmDist.map((d) => ({
          key: d.segment,
          label: d.segment,
          count: d.count,
          pct: d.pct,
          color: d.color,
          description: SEGMENT_DESCRIPTIONS[d.segment],
        }))
      : kmeansDist.map((d) => ({
          key: `Cluster ${d.cluster}`,
          label: `Cluster ${d.cluster}`,
          count: d.count,
          pct: d.pct,
          color: d.color,
          description: undefined,
        }));

  const totalCustomers = activeMethod === "rfm"
    ? rfmLabels.length
    : kmeansLabels.length;
  const unitNoun = activeMethod === "rfm" ? "segments" : "clusters";
  const totalUnits = dist.length;

  return (
    <Card className="border border-default-200">
      <Card.Header className="px-6 pt-6 pb-2">
        <Card.Title className="text-base font-semibold">
          Segment Distribution
        </Card.Title>
        <Card.Description className="text-sm text-default-500">
          {hasData
            ? `${totalCustomers.toLocaleString()} customers across ${totalUnits} ${unitNoun}.`
            : "Switch methods to compare segment sizes."}
        </Card.Description>
      </Card.Header>

      <Card.Content className="px-6 pb-6 pt-2">
        {/* Method toggle — always visible */}
        <div className="inline-flex rounded-lg bg-default-100 p-0.5 mb-4">
          <button
            type="button"
            onClick={() => setActiveMethod("rfm")}
            className={`px-3 py-1.5 text-xs rounded-md transition-colors ${
              activeMethod === "rfm"
                ? "bg-background shadow-sm text-default-900 font-medium"
                : "text-default-500 hover:text-default-700"
            }`}
          >
            RFM Segments
          </button>
          <button
            type="button"
            onClick={() => setActiveMethod("kmeans")}
            className={`px-3 py-1.5 text-xs rounded-md transition-colors ${
              activeMethod === "kmeans"
                ? "bg-background shadow-sm text-default-900 font-medium"
                : "text-default-500 hover:text-default-700"
            }`}
          >
            K-Means Clusters
          </button>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center py-16 gap-2 text-sm text-default-500">
            <Spinner size="sm" /> Loading…
          </div>
        )}

        {!isLoading && !hasData && (
          <div className="flex flex-col items-center justify-center py-10 gap-3 text-center">
            <Inbox className="h-7 w-7 text-default-400" />
            <p className="text-sm text-default-500">
              {activeMethod === "rfm"
                ? "RFM Scoring hasn't been run yet. Go to Segmentation to run it."
                : "K-Means hasn't been run yet. Go to Segmentation to run it."}
            </p>
            <Button
              color="primary"
              variant="flat"
              size="sm"
              onPress={() => useAppStore.getState().setSection("segmentation")}
            >
              Go to Segmentation
            </Button>
          </div>
        )}

        {!isLoading && hasData && (
          <>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dist}
                  layout="vertical"
                  margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
                >
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    className="text-default-500"
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={130}
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    className="text-default-600"
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.1)" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as {
                        label: string;
                        count: number;
                        pct: number;
                        description?: string;
                      };
                      return (
                        <div className="rounded-lg border border-default-200 bg-background px-3 py-2 text-xs shadow-lg max-w-64">
                          <p className="font-medium text-default-800">
                            {d.label}
                          </p>
                          <p className="text-default-600">
                            {d.count.toLocaleString()} customers (
                            {d.pct.toFixed(1)}%)
                          </p>
                          {d.description && (
                            <p className="text-default-400 mt-1">
                              {d.description}
                            </p>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {dist.map((d) => (
                      <Cell key={d.key} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Legend grid */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {dist.map((d) => (
                <div
                  key={d.key}
                  className="flex items-center gap-2 text-xs rounded px-2 py-1 hover:bg-default-50"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: d.color }}
                  />
                  <span className="font-medium text-default-700 flex-1 truncate">
                    {d.label}
                  </span>
                  <span className="tabular-nums text-default-600">
                    {d.count.toLocaleString()}
                  </span>
                  <span className="tabular-nums text-default-400 w-12 text-right">
                    {d.pct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </Card.Content>
    </Card>
  );
}
