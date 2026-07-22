"use client";

// F7.1 — Reusable UX-state helpers for TanStack Query views.
//
// Two gaps this module fills across the dashboard / evaluation / customer
// table views:
//
//   1. `ErrorRetryCard`  — the FINAL error branch (after TanStack Query's
//      `retry: 1` from providers.tsx has exhausted). Renders a warning-tinted
//      HeroUI v2 Card with an AlertTriangle icon + a "Try again" Button that
//      calls `query.refetch()` via the `onRetry` prop.
//
//   2. `Skeleton*`       — initial-load skeleton loaders (nicer than a bare
//      Spinner). Three variants cover the three high-impact async views:
//        • SkeletonKpiGrid  — 6 skeleton KPI cards in the same responsive
//          grid as kpi-cards.tsx (so the page doesn't jump on load).
//        • SkeletonTable    — header row + N body rows × M cols, matching
//          the customer-table layout.
//        • SkeletonCard     — generic title bar + 3 lines, used by the
//          metrics panel and any future async view.
//
// All variants use the existing shadcn `Skeleton` (animate-pulse) component
// at @/components/ui/skeleton, and HeroUI v2 `Card` (compound API). Colors
// are Tailwind tokens (default-*, warning, primary) so dark mode works
// automatically. No indigo/blue.

import { Card, Button } from "@heroui/react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

// ---------------------------------------------------------------------------
// ErrorRetryCard
// ---------------------------------------------------------------------------

export interface ErrorRetryCardProps {
  /** Called when the user clicks "Try again". Usually `() => query.refetch()`. */
  onRetry: () => void;
  /** Secondary message under the title. */
  message?: string;
  /** Extra classes on the outer Card (e.g. layout wrappers). */
  className?: string;
}

/**
 * Final-error state for an async view. Renders after TanStack Query has
 * exhausted its `retry` budget (1 attempt, configured in providers.tsx).
 *
 * Use it as the FIRST guard after the no-dataset guard:
 *
 *   if (!activeDatasetId) return <NoDataset />;
 *   if (query.isError)    return <ErrorRetryCard onRetry={() => query.refetch()} />;
 *   if (query.isLoading)  return <SkeletonKpiGrid />;
 *   ...
 */
export function ErrorRetryCard({
  onRetry,
  message = "We couldn't load this data. Please try again.",
  className,
}: ErrorRetryCardProps) {
  return (
    <Card
      className={cn(
        "border border-dashed border-warning/40 bg-warning/5",
        className
      )}
    >
      <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-warning/15 text-warning">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-default-800">
            Something went wrong
          </p>
          <p className="text-xs text-default-500 max-w-sm">{message}</p>
        </div>
        <Button
          color="warning"
          variant="outline"
          size="sm"
          startContent={<RefreshCw className="h-3.5 w-3.5" />}
          onPress={onRetry}
        >
          Try again
        </Button>
      </Card.Content>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// SkeletonCard — generic title bar + 3 lines
// ---------------------------------------------------------------------------

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <Card className={cn("border border-default-200", className)}>
      <Card.Content className="p-6 flex flex-col gap-4">
        {/* Title bar */}
        <Skeleton className="h-4 w-1/3" />
        {/* 3 body lines */}
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
        </div>
      </Card.Content>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// SkeletonKpiGrid — 6 skeleton KPI cards in the kpi-cards.tsx grid
// ---------------------------------------------------------------------------

/**
 * Skeleton for the 6-card KPI grid. Matches the responsive grid in
 * kpi-cards.tsx exactly (`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6
 * gap-3`) and each card matches the real card's internal layout
 * (icon square + value bar + label bar) so there's no layout shift on load.
 */
export function SkeletonKpiGrid({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3",
        className
      )}
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <Card key={i} className="border border-default-200">
          <Card.Content className="p-4 flex flex-col gap-2">
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-20" />
          </Card.Content>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// SkeletonTable — header row + N body rows × M cols
// ---------------------------------------------------------------------------

export interface SkeletonTableProps {
  /** Body row count (default 6). */
  rows?: number;
  /** Column count, including the leading index column (default 4). */
  cols?: number;
  className?: string;
}

/**
 * Skeleton for a tabular view. Renders a header row + `rows` body rows of
 * `cols` cells each, inside a bordered HeroUI v2 Card. Header cells are
 * shorter (h-3) than body cells (h-4) to mimic a real table head.
 */
export function SkeletonTable({
  rows = 6,
  cols = 4,
  className,
}: SkeletonTableProps) {
  return (
    <Card className={cn("border border-default-200", className)}>
      <Card.Content className="p-0">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead className="bg-default-100">
              <tr>
                {Array.from({ length: cols }).map((_, c) => (
                  <th
                    key={c}
                    className="px-3 py-2.5 text-left"
                    style={{ width: `${100 / cols}%` }}
                  >
                    <Skeleton className="h-3 w-2/3" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows }).map((_, r) => (
                <tr key={r} className="border-t border-default-100">
                  {Array.from({ length: cols }).map((_, c) => (
                    <td key={c} className="px-3 py-2.5">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card.Content>
    </Card>
  );
}
