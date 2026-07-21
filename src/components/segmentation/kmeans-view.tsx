"use client";

import { useState, useMemo, useEffect } from "react";
import { Button, Card, Spinner, toast } from "@heroui/react";
import {
  Play,
  Loader2,
  Boxes,
  Inbox,
  Sparkles,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceDot,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { useAppStore } from "@/stores/app-store";
import type {
  SegmentResultApiResponse,
  KmeansLabel,
  DiagnosticsResult,
} from "@/lib/segmentation/types";
import {
  buildClusterDistribution,
  CLUSTER_COLORS,
  fmtMoney,
} from "./segment-helpers";

type SortKey = "customerId" | "cluster" | "recencyDays" | "frequency" | "monetary";
type SortDir = "asc" | "desc";

const PREVIEW_SIZE = 25;

/**
 * K-Means view — k slider, diagnostics (elbow + silhouette), run button,
 * cluster distribution chart, and a sortable labelled-customer preview.
 */
export function KmeansView() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const kmeansK = useAppStore((s) => s.kmeansK);
  const setKmeansK = useAppStore((s) => s.setKmeansK);
  const kmeansSeed = useAppStore((s) => s.kmeansSeed);
  const qc = useQueryClient();
  const [sortBy, setSortBy] = useState<SortKey>("monetary");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Load existing K-Means result
  const { data, isLoading } = useQuery({
    queryKey: ["segment-result", activeDatasetId, "kmeans"],
    queryFn: async () => {
      const res = await fetch(
        `/api/segments?datasetId=${activeDatasetId}&method=kmeans`
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load K-Means result");
      }
      return (await res.json()) as SegmentResultApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  // Diagnostics (elbow + silhouette) — computed on demand
  const { data: diagnostics, isLoading: diagLoading } = useQuery({
    queryKey: ["diagnostics", activeDatasetId, kmeansSeed],
    queryFn: async () => {
      const res = await fetch(
        `/api/diagnostics?datasetId=${activeDatasetId}&seed=${kmeansSeed}`
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Diagnostics failed");
      }
      return (await res.json()) as DiagnosticsResult;
    },
    enabled: !!activeDatasetId && showDiagnostics,
  });

  const runMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/kmeans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datasetId: activeDatasetId,
          k: kmeansK,
          seed: kmeansSeed,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "K-Means failed");
      }
      return (await res.json()) as SegmentResultApiResponse;
    },
    onSuccess: (result) => {
      qc.setQueryData(["segment-result", activeDatasetId, "kmeans"], result);
      const labels = result.labels as KmeansLabel[];
      const metrics = result.metrics as {
        inertia: number;
        silhouette: number;
        iterations: number;
        clusterSizes: number[];
        k: number;
      };
      toast.success("K-Means complete", {
        description: `k=${metrics.k} · ${labels.length} customers · ${metrics.iterations} iterations · silhouette ${metrics.silhouette.toFixed(3)}`,
      });
    },
    onError: (err: Error) => {
      toast.danger("K-Means failed", { description: err.message });
    },
  });

  const labels = (data?.labels as KmeansLabel[] | undefined) ?? [];
  const metrics = data?.metrics as
    | {
        inertia: number;
        silhouette: number;
        iterations: number;
        clusterSizes: number[];
        k: number;
        seed: number;
      }
    | undefined;

  const distribution = useMemo(
    () => buildClusterDistribution(labels),
    [labels]
  );

  const previewRows = useMemo(() => {
    if (!labels.length) return [];
    const sorted = [...labels].sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortBy === "customerId") {
        return a.customerId < b.customerId ? -dir : a.customerId > b.customerId ? dir : 0;
      }
      if (sortBy === "cluster") {
        return (a.cluster - b.cluster) * dir;
      }
      return (a[sortBy] - b[sortBy]) * dir;
    });
    return sorted.slice(0, PREVIEW_SIZE);
  }, [labels, sortBy, sortDir]);

  function toggleSort(col: SortKey) {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir(col === "customerId" ? "asc" : "desc");
    }
  }

  function useOptimalK() {
    if (diagnostics?.optimalK) {
      setKmeansK(diagnostics.optimalK);
      toast.info(`Optimal k = ${diagnostics.optimalK}`, {
        description: "Silhouette argmax — click Run to cluster with this k.",
      });
    }
  }

  if (!activeDatasetId) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to run K-Means.
          </p>
        </Card.Content>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <Card className="border border-default-200">
        <Card.Content className="py-4 px-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
              <Boxes className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-default-800">
                K-Means++ Clustering
              </p>
              <p className="text-xs text-default-500">
                log1p + z-score standardize, k-means++ init, Lloyd iteration.
                Deterministic (seed {kmeansSeed}).
              </p>
            </div>
          </div>

          {/* K slider + diagnostics toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center justify-between text-sm mb-2">
                <span className="font-medium text-default-700">
                  Number of clusters (k)
                </span>
                <span className="font-mono font-semibold text-primary tabular-nums">
                  {kmeansK}
                </span>
              </label>
              <input
                type="range"
                min={2}
                max={10}
                step={1}
                value={kmeansK}
                onChange={(e) => setKmeansK(Number(e.target.value))}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-[10px] text-default-400 mt-1">
                <span>2</span>
                <span>10</span>
              </div>
            </div>
            <div className="flex flex-col gap-2 justify-end">
              <Button
                size="sm"
                variant="flat"
                color="primary"
                onPress={() => setShowDiagnostics(true)}
                isDisabled={showDiagnostics && diagLoading}
                startContent={
                  showDiagnostics && diagLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )
                }
              >
                {showDiagnostics
                  ? diagLoading
                    ? "Computing…"
                    : "Refresh diagnostics"
                  : "Show optimal-k diagnostics"}
              </Button>
              {diagnostics && (
                <Button
                  size="sm"
                  variant="flat"
                  onPress={useOptimalK}
                  className="text-xs"
                >
                  Use optimal k = {diagnostics.optimalK}
                </Button>
              )}
            </div>
          </div>

          {/* Run button */}
          <div className="flex items-center gap-3">
            <Button
              color="primary"
              size="md"
              onPress={() => runMutation.mutate()}
              isDisabled={runMutation.isPending}
            >
              {runMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {runMutation.isPending
                ? "Clustering…"
                : data
                  ? `Re-run K-Means (k=${kmeansK})`
                  : `Run K-Means (k=${kmeansK})`}
            </Button>
          </div>
        </Card.Content>
      </Card>

      {isLoading && (
        <Card className="border border-default-200">
          <Card.Content className="flex items-center justify-center py-8 gap-2 text-sm text-default-500">
            <Spinner size="sm" /> Loading previous result…
          </Card.Content>
        </Card>
      )}

      {!isLoading && !data && !runMutation.isPending && (
        <Card className="border border-dashed border-default-200">
          <Card.Content className="py-8 text-center text-sm text-default-500">
            No K-Means result yet — pick k and click{" "}
            <span className="font-medium text-default-700">Run K-Means</span>.
          </Card.Content>
        </Card>
      )}

      {/* Diagnostics charts */}
      {showDiagnostics && (
        <Card className="border border-default-200">
          <Card.Header className="px-6 pt-6 pb-2">
            <Card.Title className="text-base font-semibold">
              Optimal-k Diagnostics
            </Card.Title>
            <Card.Description className="text-sm text-default-500">
              Elbow (inertia — lower is better) and silhouette (higher is
              better) for k = 2…10. The silhouette peak suggests the natural
              cluster count.
            </Card.Description>
          </Card.Header>
          <Card.Content className="px-6 pb-6 pt-2">
            {diagLoading ? (
              <div className="flex items-center justify-center h-64 gap-2 text-sm text-default-500">
                <Spinner size="sm" /> Computing 9 k-means runs + silhouettes…
              </div>
            ) : diagnostics ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Elbow */}
                <div>
                  <p className="text-xs font-medium text-default-600 mb-2">
                    Elbow — Inertia vs k
                  </p>
                  <div className="h-56">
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
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "currentColor" }}
                          className="text-default-500"
                        />
                        <Tooltip
                          contentStyle={{
                            fontSize: 11,
                            borderRadius: 8,
                            border: "1px solid var(--heroui-default-200)",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="inertia"
                          stroke="#0d9488"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                        <ReferenceDot
                          x={diagnostics.optimalK}
                          y={
                            diagnostics.elbow.find(
                              (e) => e.k === diagnostics.optimalK
                            )?.inertia ?? 0
                          }
                          r={6}
                          fill="#0d9488"
                          stroke="#fff"
                          strokeWidth={2}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Silhouette */}
                <div>
                  <p className="text-xs font-medium text-default-600 mb-2">
                    Silhouette vs k — peak = optimal k
                  </p>
                  <div className="h-56">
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
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "currentColor" }}
                          className="text-default-500"
                          domain={[-0.2, 1]}
                        />
                        <Tooltip
                          contentStyle={{
                            fontSize: 11,
                            borderRadius: 8,
                            border: "1px solid var(--heroui-default-200)",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="silhouette"
                          stroke="#ca8a04"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                        <ReferenceDot
                          x={diagnostics.optimalK}
                          y={
                            diagnostics.silhouette.find(
                              (e) => e.k === diagnostics.optimalK
                            )?.silhouette ?? 0
                          }
                          r={6}
                          fill="#ca8a04"
                          stroke="#fff"
                          strokeWidth={2}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-default-500 py-8 text-center">
                Click &quot;Show optimal-k diagnostics&quot; to compute.
              </p>
            )}
            {diagnostics && (
              <p className="mt-3 text-xs text-default-500">
                Optimal k (silhouette argmax) ={" "}
                <span className="font-semibold text-primary">
                  {diagnostics.optimalK}
                </span>
                . Click &quot;Use optimal k&quot; above to set the slider.
              </p>
            )}
          </Card.Content>
        </Card>
      )}

      {/* Results */}
      {data && metrics && labels.length > 0 && (
        <>
          {/* Metrics strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MiniStat label="Clusters" value={String(metrics.k)} />
            <MiniStat
              label="Silhouette"
              value={metrics.silhouette.toFixed(3)}
              hint="−1..1, higher=better"
            />
            <MiniStat
              label="Inertia"
              value={metrics.inertia.toLocaleString("en-GB", { maximumFractionDigits: 1 })}
              hint="WCSS"
            />
            <MiniStat label="Iterations" value={String(metrics.iterations)} />
          </div>

          {/* Cluster distribution */}
          <Card className="border border-default-200">
            <Card.Header className="px-6 pt-6 pb-2">
              <Card.Title className="text-base font-semibold">
                Cluster Sizes
              </Card.Title>
              <Card.Description className="text-sm text-default-500">
                {labels.length.toLocaleString()} customers across {metrics.k}{" "}
                clusters.
              </Card.Description>
            </Card.Header>
            <Card.Content className="px-6 pb-6 pt-2">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={distribution}
                    margin={{ top: 4, right: 12, bottom: 4, left: 0 }}
                  >
                    <XAxis
                      dataKey="cluster"
                      tickFormatter={(v) => `C${v}`}
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      className="text-default-500"
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      className="text-default-500"
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(148,163,184,0.1)" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload as {
                          cluster: number;
                          count: number;
                          pct: number;
                        };
                        return (
                          <div className="rounded-lg border border-default-200 bg-background px-3 py-2 text-xs shadow-lg">
                            <p className="font-medium text-default-800">
                              Cluster {d.cluster}
                            </p>
                            <p className="text-default-600">
                              {d.count.toLocaleString()} customers ({d.pct.toFixed(1)}%)
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                      {distribution.map((d) => (
                        <Cell key={d.cluster} fill={d.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Cluster legend */}
              <div className="mt-3 flex flex-wrap gap-2">
                {distribution.map((d) => (
                  <div
                    key={d.cluster}
                    className="flex items-center gap-1.5 text-xs rounded bg-default-100 px-2 py-1"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: d.color }}
                    />
                    <span className="font-medium text-default-700">
                      C{d.cluster}
                    </span>
                    <span className="text-default-500 tabular-nums">
                      {d.count} · {d.pct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </Card.Content>
          </Card>

          {/* Labelled customer preview */}
          <Card className="border border-default-200">
            <Card.Header className="px-6 pt-6 pb-2">
              <Card.Title className="text-base font-semibold">
                Clustered Customers
              </Card.Title>
              <Card.Description className="text-sm text-default-500">
                Showing first {PREVIEW_SIZE} of {labels.length.toLocaleString()} · sortable.
              </Card.Description>
            </Card.Header>
            <Card.Content className="px-6 pb-6 pt-2">
              <div className="rounded-lg border border-default-200 overflow-hidden">
                <div className="overflow-x-auto scrollbar-thin">
                  <table className="w-full text-sm">
                    <thead className="bg-default-100">
                      <tr>
                        <Th label="#" />
                        <Th
                          label="Customer"
                          active={sortBy === "customerId"}
                          dir={sortDir}
                          onClick={() => toggleSort("customerId")}
                          mono
                        />
                        <Th
                          label="Cluster"
                          active={sortBy === "cluster"}
                          dir={sortDir}
                          onClick={() => toggleSort("cluster")}
                          align="center"
                        />
                        <Th
                          label="Recency (days)"
                          active={sortBy === "recencyDays"}
                          dir={sortDir}
                          onClick={() => toggleSort("recencyDays")}
                          align="right"
                        />
                        <Th
                          label="Frequency"
                          active={sortBy === "frequency"}
                          dir={sortDir}
                          onClick={() => toggleSort("frequency")}
                          align="right"
                        />
                        <Th
                          label="Monetary (£)"
                          active={sortBy === "monetary"}
                          dir={sortDir}
                          onClick={() => toggleSort("monetary")}
                          align="right"
                        />
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((l, i) => (
                        <tr
                          key={l.customerId}
                          className="border-t border-default-100 hover:bg-default-50"
                        >
                          <td className="px-3 py-1.5 text-default-400 text-xs tabular-nums">
                            {i + 1}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-default-700 whitespace-nowrap">
                            {l.customerId}
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <span
                              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold font-mono"
                              style={{
                                backgroundColor:
                                  (CLUSTER_COLORS[l.cluster % CLUSTER_COLORS.length]) + "1a",
                                color:
                                  CLUSTER_COLORS[l.cluster % CLUSTER_COLORS.length],
                              }}
                            >
                              C{l.cluster}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-default-600 whitespace-nowrap">
                            {l.recencyDays}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-default-600 whitespace-nowrap">
                            {l.frequency}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums font-medium text-default-800 whitespace-nowrap">
                            {fmtMoney(l.monetary)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card.Content>
          </Card>
        </>
      )}
    </div>
  );
}

function MiniStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg bg-default-100 px-3 py-2.5">
      <p className="text-[11px] uppercase tracking-wide text-default-400">
        {label}
      </p>
      <p className="text-lg font-semibold text-default-800 leading-tight">
        {value}
      </p>
      {hint && <p className="text-[11px] text-default-400 mt-0.5">{hint}</p>}
    </div>
  );
}

function Th({
  label,
  active,
  dir,
  onClick,
  align = "left",
  mono = false,
}: {
  label: string;
  active?: boolean;
  dir?: SortDir;
  onClick?: () => void;
  align?: "left" | "right" | "center";
  mono?: boolean;
}) {
  const alignClass =
    align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  return (
    <th
      className={`px-3 py-2 font-medium text-default-600 whitespace-nowrap select-none ${alignClass} ${
        mono ? "font-mono font-medium" : ""
      }`}
    >
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={`inline-flex items-center gap-1 hover:text-default-900 ${
            align === "right"
              ? "flex-row-reverse"
              : align === "center"
                ? "justify-center"
                : ""
          }`}
        >
          {label}
          {active ? (
            dir === "asc" ? (
              <ArrowUp className="h-3 w-3 text-primary" />
            ) : (
              <ArrowDown className="h-3 w-3 text-primary" />
            )
          ) : (
            <ArrowUpDown className="h-3 w-3 text-default-300" />
          )}
        </button>
      ) : (
        label
      )}
    </th>
  );
}
