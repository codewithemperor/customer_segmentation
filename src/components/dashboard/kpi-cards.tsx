"use client";

// F5.1 — KPI cards.
//
// Six headline numbers at the top of the dashboard: total customers, total
// revenue, average recency / frequency / monetary, and the number of active
// segments (RFM segment count, or K-Means k when RFM hasn't been run).
//
// All numbers derive from the persisted Phase 3/4 data via the shared
// `computeKpis` helper in dashboard-helpers.ts. No data fetching logic of its
// own beyond the two useQuery hooks that read existing API routes.

import { useQuery } from "@tanstack/react-query";
import { Card, Button } from "@heroui/react";
import {
  Users,
  DollarSign,
  Clock,
  Repeat,
  TrendingUp,
  Boxes,
  Inbox,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import type {
  RfmApiResponse,
  SegmentResultApiResponse,
} from "@/lib/segmentation/types";
import { computeKpis, fmtMoney } from "./dashboard-helpers";
import { ErrorRetryCard, SkeletonKpiGrid } from "@/components/common/query-state";

/**
 * 6 KPI cards: total customers, total revenue, avg R/F/M, active segments.
 * Falls back to K-Means k when RFM scoring hasn't been run.
 */
export function KpiCards() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);

  // 1. RFM table (the customer × R/F/M aggregates).
  const rfmQuery = useQuery({
    queryKey: ["rfm", activeDatasetId],
    queryFn: async () => {
      const res = await fetch(`/api/rfm?datasetId=${activeDatasetId}`);
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load RFM table");
      }
      return (await res.json()) as RfmApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  // 2. RFM segments — for metrics.segmentCount.
  const rfmSegQuery = useQuery({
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

  // 3. K-Means segments — fallback for activeSegments when RFM not run.
  const kmeansSegQuery = useQuery({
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

  // No dataset — single dashed CTA card.
  if (!activeDatasetId) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to see KPIs.
          </p>
        </Card.Content>
      </Card>
    );
  }

  // Final error state (TanStack Query's `retry: 1` from providers.tsx has
  // already exhausted). rfmQuery is the primary source of R/F/M numbers, so
  // its error takes priority over the secondary segment queries.
  if (rfmQuery.isError) {
    return (
      <ErrorRetryCard
        onRetry={() => rfmQuery.refetch()}
        message="Couldn't load the RFM table. Try again."
      />
    );
  }

  const rows = rfmQuery.data?.rows ?? [];
  const rfmMetrics = rfmSegQuery.data?.metrics as
    | { segmentCount?: number }
    | undefined;
  const kmeansMetrics = kmeansSegQuery.data?.metrics as
    | { k?: number }
    | undefined;
  const rfmSegmentCount = rfmMetrics?.segmentCount ?? null;
  const kmeansK =
    kmeansSegQuery.data?.method === "kmeans"
      ? kmeansMetrics?.k ?? null
      : null;

  const isLoading =
    rfmQuery.isLoading ||
    (rfmQuery.data === undefined && !rfmQuery.isError) ||
    rfmSegQuery.isLoading ||
    kmeansSegQuery.isLoading;

  // Loading — skeleton grid (no layout shift vs. the real grid).
  if (isLoading) {
    return <SkeletonKpiGrid />;
  }

  // RFM table is the source of truth for R/F/M numbers. If it's missing the
  // user needs to run preprocessing first.
  if (!rfmQuery.data) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Run preprocessing in the Segmentation section first.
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

  const kpis = computeKpis(rows, rfmSegmentCount, kmeansK);
  const activeSegmentsHint =
    rfmSegmentCount != null ? "RFM segments" : kmeansK != null ? "K-Means k" : "no segmentation run";

  const cards: {
    label: string;
    value: string;
    hint: string;
    icon: LucideIcon;
  }[] = [
    {
      label: "Total Customers",
      value: kpis.totalCustomers.toLocaleString(),
      hint: "distinct customers",
      icon: Users,
    },
    {
      label: "Total Revenue",
      value: "£" + fmtMoney(kpis.totalRevenue),
      hint: "Σ spend",
      icon: DollarSign,
    },
    {
      label: "Avg Recency",
      value: kpis.avgRecency.toFixed(1) + "d",
      hint: "days since last buy",
      icon: Clock,
    },
    {
      label: "Avg Frequency",
      value: kpis.avgFrequency.toFixed(1),
      hint: "invoices / customer",
      icon: Repeat,
    },
    {
      label: "Avg Monetary",
      value: "£" + fmtMoney(kpis.avgMonetary),
      hint: "spend / customer",
      icon: TrendingUp,
    },
    {
      label: "Active Segments",
      value: String(kpis.activeSegments),
      hint: activeSegmentsHint,
      icon: Boxes,
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map((c) => (
        <Card key={c.label} className="border border-default-200">
          <Card.Content className="p-4 flex flex-col gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
              <c.icon className="h-4 w-4" />
            </div>
            <p className="text-xl font-semibold text-default-800 tabular-nums leading-tight">
              {c.value}
            </p>
            <div>
              <p className="text-xs uppercase tracking-wide text-default-400">
                {c.label}
              </p>
              <p className="text-[11px] text-default-400">{c.hint}</p>
            </div>
          </Card.Content>
        </Card>
      ))}
    </div>
  );
}
