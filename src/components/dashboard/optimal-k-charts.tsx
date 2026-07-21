"use client";

// F5.5 — Optimal-k diagnostics charts.
//
// Two side-by-side recharts LineCharts: the elbow (inertia vs k) and the
// silhouette score vs k for k = 2..10. The silhouette peak (argmax) is marked
// with a teal ReferenceDot, and the user's currently-chosen k is marked with
// a yellow dashed ReferenceLine. Mirrors the diagnostics block in
// kmeans-view.tsx, but always-on (no toggle) and shared with the dashboard so
// the user can compare against their chosen k without leaving the dashboard.
//
// Diagnostics are computed server-side on demand via GET /api/diagnostics and
// cached under ["diagnostics", activeDatasetId, kmeansSeed]. The query can be
// slow (~250ms) — we show the Spinner patiently.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Spinner } from "@heroui/react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import { Inbox, Activity } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type { DiagnosticsResult } from "@/lib/segmentation/types";

/**
 * OptimalKCharts — elbow + silhouette diagnostics, with chosen k and optimal k
 * marked.
 */
export function OptimalKCharts() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const kmeansK = useAppStore((s) => s.kmeansK);
  const kmeansSeed = useAppStore((s) => s.kmeansSeed);
  const setSection = useAppStore((s) => s.setSection);

  // Diagnostics — same queryKey as kmeans-view.tsx so requests are deduped if
  // the user opens both. Returns null on 404 (no RFM table yet) or 409.
  const { data: diagnostics, isLoading } = useQuery({
    queryKey: ["diagnostics", activeDatasetId, kmeansSeed],
    queryFn: async () => {
      const res = await fetch(
        `/api/diagnostics?datasetId=${activeDatasetId}&seed=${kmeansSeed}`
      );
      if (res.status === 404 || res.status === 409) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Diagnostics failed");
      }
      return (await res.json()) as DiagnosticsResult;
    },
    enabled: !!activeDatasetId,
  });

  // Silhouette y-coordinate at the optimal k (which by definition is the max).
  const maxSilhouette = useMemo(() => {
    if (!diagnostics?.silhouette?.length) return 0;
    return Math.max(...diagnostics.silhouette.map((s) => s.silhouette));
  }, [diagnostics]);

  // --- Empty / loading / not-run states -----------------------------------

  if (!activeDatasetId) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to view optimal-k diagnostics.
          </p>
        </Card.Content>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex items-center justify-center py-8 gap-2 text-sm text-default-500">
          <Spinner size="sm" /> Computing diagnostics (9 k-means runs)…
        </Card.Content>
      </Card>
    );
  }

  if (!diagnostics) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Run preprocessing + RFM in the Segmentation section first.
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

  // --- Main render --------------------------------------------------------

  const tooltipStyle = {
    fontSize: 11,
    borderRadius: 8,
    border: "1px solid var(--heroui-default-200)",
  } as const;

  return (
    <Card className="border border-default-200">
      <Card.Header className="px-6 pt-6 pb-2">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
            <Activity className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Card.Title className="text-base font-semibold">
                Optimal-k Diagnostics
              </Card.Title>
              <span className="bg-primary/10 text-primary rounded px-2 py-0.5 text-xs font-medium">
                Optimal k = {diagnostics.optimalK}
              </span>
            </div>
            <Card.Description className="text-sm text-default-500">
              Elbow (inertia) and silhouette for k = 2..10. Optimal k = argmax
              silhouette.
            </Card.Description>
          </div>
        </div>
      </Card.Header>
      <Card.Content className="px-6 pb-6 pt-2">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Elbow */}
          <div className="rounded-lg border border-default-200 p-3">
            <p className="text-xs font-medium text-default-600 mb-1">
              Elbow — Inertia (WCSS)
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={diagnostics.elbow}
                  margin={{ top: 4, right: 12, bottom: 4, left: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="currentColor"
                    className="text-default-200"
                  />
                  <XAxis
                    dataKey="k"
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    className="text-default-500"
                    label={{
                      value: "k",
                      position: "insideBottom",
                      offset: -2,
                      fontSize: 11,
                      fill: "currentColor",
                    }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    className="text-default-500"
                    tickFormatter={(v: number) =>
                      v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(Math.round(v))
                    }
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v: number) => [v.toFixed(2), "inertia"]}
                    labelFormatter={(k: number) => `k = ${k}`}
                  />
                  <Line
                    type="monotone"
                    dataKey="inertia"
                    stroke="#0d9488"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <ReferenceLine
                    x={kmeansK}
                    stroke="#ca8a04"
                    strokeDasharray="4 4"
                    label={{
                      value: `k=${kmeansK}`,
                      fontSize: 10,
                      fill: "#ca8a04",
                      position: "top",
                    }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Silhouette */}
          <div className="rounded-lg border border-default-200 p-3">
            <p className="text-xs font-medium text-default-600 mb-1">
              Silhouette Score (higher = better)
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={diagnostics.silhouette}
                  margin={{ top: 4, right: 12, bottom: 4, left: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="currentColor"
                    className="text-default-200"
                  />
                  <XAxis
                    dataKey="k"
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    className="text-default-500"
                    label={{
                      value: "k",
                      position: "insideBottom",
                      offset: -2,
                      fontSize: 11,
                      fill: "currentColor",
                    }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    className="text-default-500"
                    tickFormatter={(v: number) => v.toFixed(2)}
                    domain={[-0.2, 1]}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v: number) => [v.toFixed(3), "silhouette"]}
                    labelFormatter={(k: number) => `k = ${k}`}
                  />
                  <Line
                    type="monotone"
                    dataKey="silhouette"
                    stroke="#0891b2"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <ReferenceLine
                    x={kmeansK}
                    stroke="#ca8a04"
                    strokeDasharray="4 4"
                  />
                  <ReferenceDot
                    x={diagnostics.optimalK}
                    y={maxSilhouette}
                    r={6}
                    fill="#0d9488"
                    stroke="#fff"
                    strokeWidth={2}
                    label={{
                      value: "max",
                      fontSize: 10,
                      fill: "#0d9488",
                      position: "top",
                    }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <p className="text-xs text-default-400 mt-2">
          Yellow dashed line marks your current k = {kmeansK}. The teal dot
          marks the silhouette-maximizing k.
        </p>
      </Card.Content>
    </Card>
  );
}
