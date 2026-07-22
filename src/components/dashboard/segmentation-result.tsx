"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Spinner, toast } from "@heroui/react";
import {
  Users,
  Boxes,
  Crown,
  RotateCcw,
  ArrowRight,
  Gauge,
  RefreshCw,
} from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type {
  SegmentResultApiResponse,
  KmeansLabel,
} from "@/lib/segmentation/types";
import { CLUSTER_COLORS, fmtMoney } from "./chart-helpers";
import {
  buildClusterTraits,
  fmtMoneySigned,
  fmtSignedPct,
} from "./cluster-traits";

/**
 * SegmentationResult — the `result` stage of the dashboard workflow.
 *
 * Headline stats (total customers, clusters, largest cluster) and a grid of
 * one card per cluster showing its size, share, and a behavioral trait label.
 * Two actions: **Evaluate** (advance to the evaluation stage) and **Start
 * over** (reset the workflow). A compact "Re-run with k=N" control lets the
 * user try a different cluster count.
 */
export function SegmentationResult() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const setStage = useAppStore((s) => s.setStage);
  const resetWorkflow = useAppStore((s) => s.resetWorkflow);
  const kmeansK = useAppStore((s) => s.kmeansK);
  const setKmeansK = useAppStore((s) => s.setKmeansK);
  const kmeansSeed = useAppStore((s) => s.kmeansSeed);

  const query = useQuery({
    queryKey: ["segment-result", activeDatasetId, "kmeans"],
    queryFn: async () => {
      const res = await fetch(
        `/api/segments?datasetId=${activeDatasetId}&method=kmeans`
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load segmentation result");
      }
      return (await res.json()) as SegmentResultApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  const labels =
    (query.data?.labels as KmeansLabel[] | undefined) ?? [];
  const traits = useMemo(() => buildClusterTraits(labels), [labels]);

  if (query.isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex items-center justify-center gap-2 py-12 text-default-500">
          <Spinner size="sm" />
          <span className="text-sm">Loading segmentation result…</span>
        </Card.Content>
      </Card>
    );
  }

  if (query.isError || !query.data || labels.length === 0) {
    return (
      <Card className="border-warning/40 border-2 border-dashed bg-warning/5">
        <Card.Content className="flex flex-col items-center justify-center gap-3 py-10 text-center">
          <p className="text-sm text-default-700">
            No segmentation result found.
          </p>
          <Button
            color="primary"
            variant="outline"
            size="sm"
            onPress={() => resetWorkflow()}
          >
            Start over
          </Button>
        </Card.Content>
      </Card>
    );
  }

  const totalCustomers = labels.length;
  const clusterCount = traits.length;
  const largest = traits.reduce(
    (max, t) => (t.count > max.count ? t : max),
    traits[0]
  );
  const k = (query.data.params as { k?: number }).k ?? kmeansK;

  return (
    <div className="space-y-6">
      {/* Headline stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={Users}
          label="Customers segmented"
          value={totalCustomers.toLocaleString()}
        />
        <StatCard
          icon={Boxes}
          label="Clusters"
          value={String(clusterCount)}
          caption={`k = ${k}`}
        />
        <StatCard
          icon={Crown}
          label="Largest cluster"
          value={`Cluster ${largest.cluster}`}
          caption={`${largest.count} customers · ${largest.pct.toFixed(1)}%`}
        />
      </div>

      {/* Cluster cards */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-default-500">
            Clusters
          </h3>
          <span className="text-xs text-default-400">
            What each cluster means
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {traits.map((t) => {
            const color = CLUSTER_COLORS[t.cluster % CLUSTER_COLORS.length];
            return (
              <Card key={t.cluster} className="border border-default-200">
                <Card.Content className="p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <span className="font-semibold">Cluster {t.cluster}</span>
                    </div>
                    <span className="text-xs font-medium text-default-400">
                      {t.pct.toFixed(1)}%
                    </span>
                  </div>

                  <p className="mt-2 text-xs font-medium uppercase tracking-wide text-primary">
                    {t.headline}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-default-600">
                    {t.meaning}
                  </p>

                  {/* Per-dimension comparison vs average */}
                  <div className="mt-4 space-y-1.5">
                    <DimRow
                      label="Spend"
                      value={fmtMoneySigned(t.meanMonetary)}
                      band={t.dimensions.monetary.band}
                      deltaPct={t.dimensions.monetary.deltaPct}
                    />
                    <DimRow
                      label="Frequency"
                      value={`${t.meanFrequency} orders`}
                      band={t.dimensions.frequency.band}
                      deltaPct={t.dimensions.frequency.deltaPct}
                    />
                    <DimRow
                      label="Recency"
                      value={`${t.meanRecency} days`}
                      band={t.dimensions.recency.band}
                      deltaPct={t.dimensions.recency.deltaPct}
                      invert
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <MiniStat
                      label="Customers"
                      value={t.count.toLocaleString()}
                    />
                    <MiniStat
                      label="Avg spend"
                      value={fmtMoneySigned(t.meanMonetary)}
                    />
                    <MiniStat label="Avg orders" value={String(t.meanFrequency)} />
                  </div>
                </Card.Content>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Re-run control + stage actions */}
      <Card className="border border-default-200 bg-content1">
        <Card.Content className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Gauge className="h-5 w-5 text-default-400" />
            <div>
              <p className="text-sm font-medium">Not happy with the clusters?</p>
              <p className="text-xs text-default-500">
                Re-run with a different number of clusters (k).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-default-600">
              k =
            </label>
            <input
              type="number"
              min={2}
              max={10}
              value={kmeansK}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 2 && v <= 10) {
                  setKmeansK(v);
                }
              }}
              className="h-9 w-16 rounded-md border border-default-200 bg-background px-2 text-sm tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <Button
              variant="outline"
              color="primary"
              size="sm"
              startContent={<RefreshCw className="h-3.5 w-3.5" />}
              onPress={async () => {
                // Re-run K-Means with the new k, then refetch.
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
                  toast.danger("Re-run failed", {
                    description: err.error || "Could not re-run K-Means.",
                  });
                  return;
                }
                query.refetch();
              }}
            >
              Re-run
            </Button>
          </div>
        </Card.Content>
      </Card>

      {/* Stage actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        <Button
          variant="ghost"
          startContent={<RotateCcw className="h-4 w-4" />}
          onPress={() => resetWorkflow()}
        >
          Start over
        </Button>
        <Button
          color="primary"
          size="lg"
          endContent={<ArrowRight className="h-4 w-4" />}
          onPress={() => setStage("evaluation")}
        >
          Evaluate
        </Button>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  caption,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  caption?: string;
}) {
  return (
    <Card className="border border-default-200">
      <Card.Content className="p-5">
        <div className="flex items-center gap-2 text-default-400">
          <Icon className="h-4 w-4" />
          <span className="text-xs font-medium uppercase tracking-wide">
            {label}
          </span>
        </div>
        <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
        {caption && <p className="mt-0.5 text-xs text-default-500">{caption}</p>}
      </Card.Content>
    </Card>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-default-100 px-2 py-2">
      <p className="text-sm font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[10px] uppercase tracking-wide text-default-400">
        {label}
      </p>
    </div>
  );
}

/**
 * DimRow — one comparison row (Spend / Frequency / Recency) showing the
 * cluster's value and how it compares to the overall average. `invert` is set
 * for recency, where lower is better (so "higher" band still renders green).
 */
function DimRow({
  label,
  value,
  band,
  deltaPct,
  invert,
}: {
  label: string;
  value: string;
  band: "higher" | "lower" | "average";
  deltaPct: number;
  invert?: boolean;
}) {
  // For recency (invert), the "good" direction is the opposite sign.
  const goodBand = invert ? "lower" : "higher";
  const badBand = invert ? "higher" : "lower";
  const tone =
    band === "average"
      ? "text-default-400"
      : band === goodBand
        ? "text-success"
        : band === badBand
          ? "text-danger"
          : "text-default-400";
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-default-500">{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-medium tabular-nums text-default-700">{value}</span>
        <span className={`tabular-nums ${tone}`}>
          {band === "average" ? "avg" : fmtSignedPct(deltaPct)}
        </span>
      </span>
    </div>
  );
}

// Re-export so callers don't need a second import.
export { fmtMoney };
