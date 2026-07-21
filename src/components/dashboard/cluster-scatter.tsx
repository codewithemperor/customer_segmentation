"use client";

// F5.4 — Cluster / segment scatter.
//
// X = Recency (days), Y = Monetary (£), bubble size = Frequency, color = the
// active segmentation method (RFM segment color or K-Means cluster color).
// Points are merged from BOTH persisted SegmentResults so the user can flip
// between methods without re-fetching. Optional log-scale toggle on Monetary
// (helps when a handful of high-spend customers dominate the linear axis).
//
// Style mirrors kmeans-view.tsx: HeroUI Card compound + recharts + the
// `bg-default-100 rounded-lg p-0.5` segmented-control toggle.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Spinner } from "@heroui/react";
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Inbox, Boxes, ScatterChart as ScatterChartIcon } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type {
  SegmentResultApiResponse,
  RfmScoredLabel,
  KmeansLabel,
} from "@/lib/segmentation/types";
import {
  mergeCustomerRows,
  buildScatterPoints,
  fmtMoney,
  type ScatterPoint,
} from "./dashboard-helpers";

/** A scatter point enriched with the log10 monetary value for the log axis. */
interface PlottedPoint extends ScatterPoint {
  logMonetary: number;
}

/** One legend group: a label (segment name or `C{n}`), its color, and points. */
interface ScatterGroup {
  name: string;
  color: string;
  points: PlottedPoint[];
}

/**
 * ClusterScatter — R vs M bubble plot colored by the active method.
 */
export function ClusterScatter() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const activeMethod = useAppStore((s) => s.activeMethod);
  const setActiveMethod = useAppStore((s) => s.setActiveMethod);
  const setSection = useAppStore((s) => s.setSection);
  const [logScale, setLogScale] = useState(false);

  // Fetch BOTH persisted segment results (404 → null). The queryKeys match the
  // ones used in rfm-scoring-view.tsx / kmeans-view.tsx so TanStack Query
  // dedupes requests across the dashboard.
  const { data: rfmData, isLoading: rfmLoading } = useQuery({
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

  const { data: kmeansData, isLoading: kmeansLoading } = useQuery({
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

  const rfmLabels =
    (rfmData?.labels as RfmScoredLabel[] | undefined) ?? null;
  const kmeansLabels =
    (kmeansData?.labels as KmeansLabel[] | undefined) ?? null;

  // Merge once — both label sets are joined on customerId.
  const mergedRows = useMemo(
    () => mergeCustomerRows(rfmLabels, kmeansLabels),
    [rfmLabels, kmeansLabels]
  );

  // Recolor when the active method changes (cheap).
  const scatterPoints = useMemo(
    () => buildScatterPoints(mergedRows, activeMethod),
    [mergedRows, activeMethod]
  );

  // Add the logMonetary field + group by color so each cluster/segment gets its
  // own <Scatter> (works correctly with Legend and per-group coloring).
  const groups = useMemo<ScatterGroup[]>(() => {
    const points: PlottedPoint[] = scatterPoints.map((p) => ({
      ...p,
      logMonetary: Math.log10(p.monetary + 1),
    }));
    const map = new Map<string, ScatterGroup>();
    for (const p of points) {
      const key = p.color;
      let g = map.get(key);
      if (!g) {
        // Derive a readable legend name from the first point of this color.
        let name: string;
        if (activeMethod === "rfm") {
          name = p.segment ?? "Unlabelled";
        } else {
          name = p.cluster != null ? `Cluster ${p.cluster}` : "Unlabelled";
        }
        g = { name, color: key, points: [] };
        map.set(key, g);
      }
      g.points.push(p);
    }
    // Sort groups for stable legend order:
    //  - RFM: by canonical segment order is overkill here; sort by name.
    //  - K-Means: by cluster id.
    const arr = [...map.values()];
    arr.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return arr;
  }, [scatterPoints, activeMethod]);

  // --- Empty / loading / not-run states -----------------------------------

  if (!activeDatasetId) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to view the cluster scatter.
          </p>
        </Card.Content>
      </Card>
    );
  }

  const isLoading = rfmLoading || kmeansLoading;
  if (isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex items-center justify-center py-8 gap-2 text-sm text-default-500">
          <Spinner size="sm" /> Loading segments…
        </Card.Content>
      </Card>
    );
  }

  if (activeMethod === "rfm" && !rfmData) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Run RFM Scoring first to colour customers by segment.
          </p>
          <Button
            size="sm"
            variant="flat"
            color="primary"
            onPress={() => setSection("segmentation")}
          >
            Go to Segmentation
          </Button>
        </Card.Content>
      </Card>
    );
  }

  if (activeMethod === "kmeans" && !kmeansData) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Run K-Means first to colour customers by cluster.
          </p>
          <Button
            size="sm"
            variant="flat"
            color="primary"
            onPress={() => setSection("segmentation")}
          >
            Go to Segmentation
          </Button>
        </Card.Content>
      </Card>
    );
  }

  if (mergedRows.length === 0) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">No data.</p>
        </Card.Content>
      </Card>
    );
  }

  // --- Main render --------------------------------------------------------

  return (
    <Card className="border border-default-200">
      <Card.Header className="px-6 pt-6 pb-2">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
            <ScatterChartIcon className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <Card.Title className="text-base font-semibold">
              Cluster Scatter
            </Card.Title>
            <Card.Description className="text-sm text-default-500">
              Recency (X) vs Monetary (Y), bubble size = Frequency. Color ={" "}
              {activeMethod === "rfm" ? "RFM segment" : "K-Means cluster"}.
            </Card.Description>
          </div>
        </div>
      </Card.Header>
      <Card.Content className="px-6 pb-6 pt-2 space-y-3">
        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex bg-default-100 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setActiveMethod("rfm")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                activeMethod === "rfm"
                  ? "bg-background shadow-sm text-default-800"
                  : "text-default-500 hover:text-default-700"
              }`}
            >
              RFM Segments
            </button>
            <button
              type="button"
              onClick={() => setActiveMethod("kmeans")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                activeMethod === "kmeans"
                  ? "bg-background shadow-sm text-default-800"
                  : "text-default-500 hover:text-default-700"
              }`}
            >
              K-Means Clusters
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-default-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={logScale}
              onChange={(e) => setLogScale(e.target.checked)}
              className="h-4 w-4 rounded accent-primary"
            />
            Log scale (Monetary)
          </label>

          <div className="ml-auto inline-flex items-center gap-1.5 text-xs text-default-400">
            <Boxes className="h-3.5 w-3.5" />
            <span>
              {mergedRows.length.toLocaleString()} customers
            </span>
          </div>
        </div>

        {/* Chart */}
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart
              margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="currentColor"
                className="text-default-200"
              />
              <XAxis
                type="number"
                dataKey="recencyDays"
                name="Recency"
                unit="d"
                tick={{ fontSize: 11, fill: "currentColor" }}
                className="text-default-500"
              />
              <YAxis
                type="number"
                dataKey={logScale ? "logMonetary" : "monetary"}
                name="Monetary"
                tick={{ fontSize: 11, fill: "currentColor" }}
                className="text-default-500"
                tickFormatter={(v: number) =>
                  "£" +
                  (v >= 1000
                    ? (v / 1000).toFixed(1) + "k"
                    : v.toFixed(0))
                }
                scale={logScale ? "log" : "linear"}
                domain={logScale ? [1, "auto"] : [0, "auto"]}
                allowDataOverflow
              />
              <ZAxis
                type="number"
                dataKey="frequency"
                range={[30, 400]}
                name="Frequency"
              />
              <Tooltip
                cursor={{ strokeDasharray: "3 3" }}
                content={<ScatterTooltip logScale={logScale} />}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {groups.map((g) => (
                <Scatter
                  key={g.name}
                  name={g.name}
                  data={g.points}
                  fill={g.color}
                  fillOpacity={0.7}
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </Card.Content>
    </Card>
  );
}

/**
 * Custom tooltip — renders a small bordered card with the customer id (mono),
 * R/F/M values, and the segment or cluster label.
 */
function ScatterTooltip({
  active,
  payload,
  logScale,
}: {
  active?: boolean;
  payload?: Array<{ payload: PlottedPoint }>;
  logScale: boolean;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const label =
    p.segment != null
      ? p.segment
      : p.cluster != null
        ? `Cluster ${p.cluster}`
        : "Unlabelled";
  return (
    <div className="rounded-lg border border-default-200 bg-background px-3 py-2 text-xs shadow-lg">
      <p className="font-mono font-medium text-default-800">{p.customerId}</p>
      <p className="text-default-600">Recency: {p.recencyDays}d</p>
      <p className="text-default-600">Frequency: {p.frequency}</p>
      <p className="text-default-600">
        Monetary: £{fmtMoney(p.monetary)}
        {logScale && (
          <span className="text-default-400">
            {" "}
            (log₁₀ {p.logMonetary.toFixed(2)})
          </span>
        )}
      </p>
      <p className="mt-0.5 font-medium text-default-700">{label}</p>
    </div>
  );
}
