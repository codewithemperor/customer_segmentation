"use client";

// F6.2 — Method Comparison view (RFM segments vs K-Means clusters).
//
// Side-by-side summary cards (RFM left, K-Means right) followed by an
// optional crossover matrix when BOTH methods have been run. Each cell in
// the matrix is colored by its share of the row total — darker teal = a
// larger share of that segment falls into that cluster.
//
// Fetches /api/metrics with the shared ["evaluation", activeDatasetId]
// queryKey so requests dedupe with metrics-panel + segment-narratives +
// the section container.

import { useQuery } from "@tanstack/react-query";
import { Card, Button, Spinner } from "@heroui/react";
import { Columns2, Inbox, Grid3x3 } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type { EvaluationApiResponse } from "@/lib/segmentation/types";
import {
  segmentColor,
  clusterColor,
  fmtBalance,
  fmtMoney,
  balanceLabel,
  balanceToneClass,
} from "./evaluation-helpers";

/**
 * Map a 0–1 share value to a teal scale (teal-50 → teal-600).
 * Linear interpolation between rgb(240,253,250) and rgb(13,148,136).
 * (Same pattern as rfm-heatmap.tsx — kept local so the two views are
 * independent.)
 */
function heatColor(pct: number): string {
  const t = Math.max(0, Math.min(1, pct));
  const r = Math.round(240 + (13 - 240) * t);
  const g = Math.round(253 + (148 - 253) * t);
  const b = Math.round(250 + (136 - 250) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Text color for a colored cell — white on dark, slate-900 on light. */
function textColorFor(pct: number): string {
  return pct > 0.55 ? "#ffffff" : "#0f172a";
}

/** RFM "Top 3 by size" + mean RFM table — rendered when data.rfm is present. */
function RfmSummary({ data }: { data: EvaluationApiResponse["rfm"] }) {
  if (!data) {
    return (
      <p className="text-sm text-default-400 italic">
        RFM Scoring hasn&apos;t been run.
      </p>
    );
  }

  const top3 = [...data.segmentSummaries]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  const balance = balanceLabel(data.balance.normalizedEntropy);

  return (
    <div className="space-y-3">
      <div className="space-y-0.5">
        <p className="text-sm text-default-700">
          <span className="font-medium">{data.segmentCount}</span> segments ·{" "}
          <span className="font-medium">
            {data.totalCustomers.toLocaleString()}
          </span>{" "}
          customers
        </p>
        <p className="text-xs text-default-500">
          Balance:{" "}
          <span
            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${balanceToneClass(
              balance.tone
            )}`}
          >
            {balance.text}
          </span>{" "}
          (H={fmtBalance(data.balance.entropy)}, Gini=
          {fmtBalance(data.balance.gini)})
        </p>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-wide text-default-400 mb-1.5">
          Top 3 by size
        </p>
        <ul className="space-y-1">
          {top3.map((s) => (
            <li
              key={s.segment}
              className="flex items-center gap-2 text-sm text-default-700"
            >
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: segmentColor(s.segment) }}
              />
              <span className="flex-1 truncate">{s.segment}</span>
              <span className="tabular-nums text-default-500">
                {s.count.toLocaleString()} ({s.pct.toFixed(1)}%)
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-wide text-default-400 mb-1.5">
          Mean RFM per segment
        </p>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-default-400">
                <th className="px-2 py-1 text-left font-medium">Segment</th>
                <th className="px-2 py-1 text-right font-medium">R (d)</th>
                <th className="px-2 py-1 text-right font-medium">F</th>
                <th className="px-2 py-1 text-right font-medium">M (£)</th>
              </tr>
            </thead>
            <tbody>
              {top3.map((s) => (
                <tr key={s.segment} className="border-t border-default-100">
                  <td className="px-2 py-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-sm shrink-0"
                        style={{ backgroundColor: segmentColor(s.segment) }}
                      />
                      <span className="text-default-700 truncate">
                        {s.segment}
                      </span>
                    </span>
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums text-default-600">
                    {s.meanRecency.toFixed(0)}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums text-default-600">
                    {s.meanFrequency.toFixed(2)}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums text-default-600">
                    {fmtMoney(s.meanMonetary)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** K-Means "Top 3 by size" + mean RFM table — rendered when data.kmeans is present. */
function KmeansSummary({
  data,
}: {
  data: EvaluationApiResponse["kmeans"];
}) {
  if (!data) {
    return (
      <p className="text-sm text-default-400 italic">
        K-Means hasn&apos;t been run.
      </p>
    );
  }

  const top3 = [...data.clusterSummaries]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  const balance = balanceLabel(data.metrics.balance.normalizedEntropy);

  return (
    <div className="space-y-3">
      <div className="space-y-0.5">
        <p className="text-sm text-default-700">
          <span className="font-medium">k = {data.k}</span> ·{" "}
          <span className="font-medium">
            {data.totalCustomers.toLocaleString()}
          </span>{" "}
          customers
        </p>
        <p className="text-xs text-default-500">
          Balance:{" "}
          <span
            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${balanceToneClass(
              balance.tone
            )}`}
          >
            {balance.text}
          </span>{" "}
          (H={fmtBalance(data.metrics.balance.entropy)}, Gini=
          {fmtBalance(data.metrics.balance.gini)})
        </p>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-wide text-default-400 mb-1.5">
          Top 3 by size
        </p>
        <ul className="space-y-1">
          {top3.map((c) => (
            <li
              key={c.cluster}
              className="flex items-center gap-2 text-sm text-default-700"
            >
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: clusterColor(c.cluster) }}
              />
              <span className="flex-1">Cluster {c.cluster}</span>
              <span className="tabular-nums text-default-500">
                {c.count.toLocaleString()} ({c.pct.toFixed(1)}%)
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-wide text-default-400 mb-1.5">
          Mean RFM per cluster
        </p>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-default-400">
                <th className="px-2 py-1 text-left font-medium">Cluster</th>
                <th className="px-2 py-1 text-right font-medium">R (d)</th>
                <th className="px-2 py-1 text-right font-medium">F</th>
                <th className="px-2 py-1 text-right font-medium">M (£)</th>
              </tr>
            </thead>
            <tbody>
              {top3.map((c) => (
                <tr key={c.cluster} className="border-t border-default-100">
                  <td className="px-2 py-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-sm shrink-0"
                        style={{ backgroundColor: clusterColor(c.cluster) }}
                      />
                      <span className="text-default-700">Cluster {c.cluster}</span>
                    </span>
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums text-default-600">
                    {c.meanRecency.toFixed(0)}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums text-default-600">
                    {c.meanFrequency.toFixed(2)}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums text-default-600">
                    {fmtMoney(c.meanMonetary)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** Crossover matrix + dominant-segment/cluster insight boxes. */
function CrossoverMatrixView({
  crossover,
}: {
  crossover: NonNullable<EvaluationApiResponse["crossover"]>;
}) {
  return (
    <div className="space-y-4">
      {/* Matrix table */}
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-default-400">
              <th className="px-3 py-2 text-left font-medium sticky left-0 bg-background">
                Segment
              </th>
              {crossover.clusters.map((clu) => (
                <th
                  key={clu}
                  className="px-3 py-2 text-center font-medium whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: clusterColor(clu) }}
                    />
                    Cluster {clu}
                  </span>
                </th>
              ))}
              <th className="px-3 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {crossover.segments.map((seg, segIdx) => {
              const rowTotal = crossover.rowTotals[segIdx] ?? 0;
              return (
                <tr key={seg} className="border-t border-default-100">
                  <td className="px-3 py-2 whitespace-nowrap sticky left-0 bg-background">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: segmentColor(seg) }}
                      />
                      <span className="font-medium text-default-700">{seg}</span>
                    </span>
                  </td>
                  {crossover.clusters.map((clu, cluIdx) => {
                    const count = crossover.cells[segIdx]?.[cluIdx] ?? 0;
                    const pct = rowTotal > 0 ? count / rowTotal : 0;
                    return (
                      <td
                        key={clu}
                        className="px-3 py-2.5 text-center font-medium tabular-nums rounded-md"
                        style={{
                          backgroundColor: count > 0 ? heatColor(pct) : undefined,
                          color: count > 0 ? textColorFor(pct) : undefined,
                        }}
                        title={`${seg} × Cluster ${clu}: ${count} customers (${(
                          pct * 100
                        ).toFixed(1)}% of segment)`}
                      >
                        {count > 0 ? count : ""}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-right tabular-nums text-default-500">
                    {rowTotal.toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-default-200 text-default-500">
              <td className="px-3 py-2 text-left font-medium uppercase text-[11px] tracking-wide">
                Total
              </td>
              {crossover.clusters.map((clu, cluIdx) => (
                <td
                  key={clu}
                  className="px-3 py-2 text-center tabular-nums"
                >
                  {(crossover.colTotals[cluIdx] ?? 0).toLocaleString()}
                </td>
              ))}
              <td className="px-3 py-2 text-right tabular-nums font-medium">
                {crossover.total.toLocaleString()}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Insight boxes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg border border-default-200 p-3 space-y-1.5">
          <p className="text-xs font-medium text-default-600">
            Dominant cluster per segment
          </p>
          <ul className="space-y-1 text-sm">
            {crossover.dominantClusterPerSegment.map((d) => (
              <li
                key={d.segment}
                className="flex items-center gap-2 text-default-700"
              >
                <span
                  className="h-2 w-2 rounded-sm shrink-0"
                  style={{ backgroundColor: segmentColor(d.segment) }}
                />
                <span className="flex-1 truncate">{d.segment}</span>
                <span className="text-default-400">→</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-sm shrink-0"
                    style={{ backgroundColor: clusterColor(d.cluster) }}
                  />
                  <span>
                    Cluster {d.cluster}{" "}
                    <span className="text-default-400">
                      ({d.pct.toFixed(0)}%)
                    </span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-default-200 p-3 space-y-1.5">
          <p className="text-xs font-medium text-default-600">
            Dominant segment per cluster
          </p>
          <ul className="space-y-1 text-sm">
            {crossover.dominantSegmentPerCluster.map((d) => (
              <li
                key={d.cluster}
                className="flex items-center gap-2 text-default-700"
              >
                <span
                  className="h-2 w-2 rounded-sm shrink-0"
                  style={{ backgroundColor: clusterColor(d.cluster) }}
                />
                <span>Cluster {d.cluster}</span>
                <span className="text-default-400">→</span>
                <span className="inline-flex items-center gap-1.5 flex-1 justify-end">
                  <span
                    className="h-2 w-2 rounded-sm shrink-0"
                    style={{ backgroundColor: segmentColor(d.segment) }}
                  />
                  <span className="truncate">
                    {d.segment}{" "}
                    <span className="text-default-400">
                      ({d.pct.toFixed(0)}%)
                    </span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * ComparisonView — side-by-side RFM vs K-Means summary + crossover matrix.
 * F6.2 leaf component.
 */
export function ComparisonView() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const setSection = useAppStore((s) => s.setSection);

  const { data, isLoading } = useQuery({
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

  // --- State guards ---------------------------------------------------------

  if (!activeDatasetId) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to see the method comparison.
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
            Method Comparison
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
    // 404 — no metrics at all (no RFM + no K-Means persisted).
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            No evaluation metrics yet. Run segmentation first.
          </p>
          <Button
            color="primary"
            variant="flat"
            size="sm"
            onPress={() => setSection("segmentation")}
          >
            Go to Segmentation
          </Button>
        </Card.Content>
      </Card>
    );
  }

  if (!data.rfm && !data.kmeans) {
    // Both methods missing.
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            No segmentation results yet. Run RFM scoring or K-Means in the
            Segmentation section.
          </p>
          <Button
            color="primary"
            variant="flat"
            size="sm"
            onPress={() => setSection("segmentation")}
          >
            Go to Segmentation
          </Button>
        </Card.Content>
      </Card>
    );
  }

  const onlyOneMethodRan = !!data.rfm !== !!data.kmeans;

  // --- Main render ----------------------------------------------------------
  return (
    <Card className="border border-default-200">
      <Card.Header className="px-6 pt-6 pb-2">
        <div className="flex items-center gap-2">
          <Columns2 className="h-4 w-4 text-primary" />
          <Card.Title className="text-base font-semibold">
            Method Comparison
          </Card.Title>
        </div>
        <Card.Description className="text-sm text-default-500">
          RFM segments vs K-Means clusters side by side.
        </Card.Description>
      </Card.Header>
      <Card.Content className="px-6 pb-6 pt-2 space-y-5">
        {/* Part A — side-by-side summary cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-default-200 border-t-2 border-t-teal-600 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-default-800">
                RFM Segments
              </h3>
            </div>
            <RfmSummary data={data.rfm} />
          </div>

          <div className="rounded-lg border border-default-200 border-t-2 border-t-amber-600 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-default-800">
                K-Means Clusters
              </h3>
            </div>
            <KmeansSummary data={data.kmeans} />
          </div>
        </div>

        {/* Part B — crossover matrix (requires BOTH methods) */}
        {data.crossover ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Grid3x3 className="h-4 w-4 text-default-500" />
              <h3 className="text-sm font-semibold text-default-800">
                RFM Segments × K-Means Clusters — Crossover Matrix
              </h3>
            </div>
            <p className="text-xs text-default-500">
              {data.crossover.total.toLocaleString()} customers labelled by both
              methods. Darker cells = larger share of that segment.
            </p>
            <CrossoverMatrixView crossover={data.crossover} />
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-default-200 p-4 text-center">
            <p className="text-sm text-default-500">
              {onlyOneMethodRan
                ? "Run both methods to see the crossover matrix."
                : "Crossover matrix unavailable."}
            </p>
          </div>
        )}
      </Card.Content>
    </Card>
  );
}
