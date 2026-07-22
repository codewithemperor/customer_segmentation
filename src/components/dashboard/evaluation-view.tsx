"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Spinner } from "@heroui/react";
import {
  Users,
  Boxes,
  Crown,
  RotateCcw,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Download,
  Info,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ScatterChart,
  Scatter,
  ZAxis,
  CartesianGrid,
  Legend,
} from "recharts";
import { useAppStore } from "@/stores/app-store";
import type {
  SegmentResultApiResponse,
  KmeansLabel,
} from "@/lib/segmentation/types";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { CLUSTER_COLORS, fmtMoney, fmtNaira } from "./chart-helpers";
import {
  buildClusterTraits,
  explainCustomer,
  fmtSignedPct,
  type ClusterTrait,
} from "./cluster-traits";

type SortKey = "customerId" | "cluster" | "recencyDays" | "frequency" | "monetary";
type SortDir = "asc" | "desc";

const PAGE_SIZES = [25, 50, 100];

/**
 * EvaluationView — the `evaluation` stage of the dashboard workflow.
 *
 * Shows headline stats, a cluster-distribution bar chart, a recency×monetary
 * scatter colored by cluster, and a paginated + searchable + sortable table of
 * EVERY customer with their assigned cluster. This table is the fix for the old
 * "only 25/30 rows" preview — it renders all customers, paginated client-side.
 */
export function EvaluationView() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const resetWorkflow = useAppStore((s) => s.resetWorkflow);

  const query = useQuery({
    queryKey: ["segment-result", activeDatasetId, "kmeans"],
    queryFn: async () => {
      const res = await fetch(
        `/api/segments?datasetId=${activeDatasetId}&method=kmeans`
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load segments");
      }
      return (await res.json()) as SegmentResultApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  const labels =
    (query.data?.labels as KmeansLabel[] | undefined) ?? [];
  const traits = useMemo(() => buildClusterTraits(labels), [labels]);

  // Scatter: recency × monetary, bubble size = frequency, colored by cluster.
  // Grouped by color so each cluster is its own <Scatter> (legend works).
  // NOTE: all hooks must run before any early return (Rules of Hooks).
  const scatterGroups = useMemo(() => {
    const map = new Map<number, KmeansLabel[]>();
    for (const l of labels) {
      const arr = map.get(l.cluster);
      if (arr) arr.push(l);
      else map.set(l.cluster, [l]);
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([cluster, points]) => ({
        cluster,
        color: CLUSTER_COLORS[cluster % CLUSTER_COLORS.length],
        points: points.map((p) => ({
          customerId: p.customerId,
          recencyDays: p.recencyDays,
          frequency: p.frequency,
          monetary: p.monetary,
        })),
      }));
  }, [labels]);

  if (query.isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex items-center justify-center gap-2 py-12 text-default-500">
          <Spinner size="sm" />
          <span className="text-sm">Loading evaluation…</span>
        </Card.Content>
      </Card>
    );
  }

  if (query.isError || !query.data || labels.length === 0) {
    return (
      <Card className="border-warning/40 border-2 border-dashed bg-warning/5">
        <Card.Content className="flex flex-col items-center justify-center gap-3 py-10 text-center">
          <p className="text-sm text-default-700">
            No segmentation result to evaluate.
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

  // Chart data shapes.
  const distData = traits.map((t) => ({
    name: `Cluster ${t.cluster}`,
    count: t.count,
    pct: t.pct,
    color: CLUSTER_COLORS[t.cluster % CLUSTER_COLORS.length],
  }));

  return (
    <div className="space-y-6">
      {/* Headline stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={Users}
          label="Total customers"
          value={totalCustomers.toLocaleString()}
        />
        <StatCard
          icon={Boxes}
          label="Segments"
          value={String(clusterCount)}
        />
        <StatCard
          icon={Crown}
          label="Largest segment"
          value={`Cluster ${largest.cluster}`}
          caption={`${largest.pct.toFixed(1)}% of customers`}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Distribution bar chart */}
        <Card className="border border-default-200">
          <Card.Header className="px-6 pb-2 pt-6">
            <Card.Title className="text-base font-semibold">
              Segment distribution
            </Card.Title>
            <Card.Description className="text-sm text-default-500">
              Customers per cluster.
            </Card.Description>
          </Card.Header>
          <Card.Content className="px-6 pb-6 pt-2">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={distData}
                  margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
                >
                  <XAxis
                    dataKey="name"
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
                        name: string;
                        count: number;
                        pct: number;
                      };
                      return (
                        <div className="max-w-64 rounded-lg border border-default-200 bg-background px-3 py-2 text-xs shadow-lg">
                          <p className="font-medium text-default-800">
                            {d.name}
                          </p>
                          <p className="text-default-600">
                            {d.count.toLocaleString()} customers ({d.pct.toFixed(1)}%)
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {distData.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card.Content>
        </Card>

        {/* Scatter */}
        <Card className="border border-default-200">
          <Card.Header className="px-6 pb-2 pt-6">
            <Card.Title className="text-base font-semibold">
              Cluster scatter
            </Card.Title>
            <Card.Description className="text-sm text-default-500">
              Recency × Monetary, bubble size = Frequency.
            </Card.Description>
          </Card.Header>
          <Card.Content className="px-6 pb-6 pt-2">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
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
                    dataKey="monetary"
                    name="Monetary"
                    tick={{ fontSize: 11, fill: "currentColor" }}
                    className="text-default-500"
                    tickFormatter={(v: number) =>
                      "₦" +
                      (v >= 1000 ? (v / 1000).toFixed(1) + "k" : v.toFixed(0))
                    }
                  />
                  <ZAxis
                    type="number"
                    dataKey="frequency"
                    range={[30, 400]}
                    name="Frequency"
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3" }}
                    content={<ScatterTooltip />}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {scatterGroups.map((g) => (
                    <Scatter
                      key={g.cluster}
                      name={`Cluster ${g.cluster}`}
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
      </div>

      {/* Full customer table */}
      <CustomerTable labels={labels} traits={traits} />

      {/* Stage actions */}
      <div className="flex justify-end">
        <Button
          variant="ghost"
          startContent={<RotateCcw className="h-4 w-4" />}
          onPress={() => resetWorkflow()}
        >
          Start over
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Full customer table — paginated, searchable, sortable
// ---------------------------------------------------------------------------

function CustomerTable({
  labels,
  traits,
}: {
  labels: KmeansLabel[];
  traits: ClusterTrait[];
}) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("customerId");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState<KmeansLabel | null>(null);

  // Cluster trait lookup for the detail drawer.
  const traitByCluster = useMemo(() => {
    const m = new Map<number, ClusterTrait>();
    for (const t of traits) m.set(t.cluster, t);
    return m;
  }, [traits]);

  // Filter + sort (memoized).
  const processed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? labels.filter((l) => l.customerId.toLowerCase().includes(q))
      : labels;

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "customerId":
          cmp = a.customerId < b.customerId ? -1 : a.customerId > b.customerId ? 1 : 0;
          break;
        case "cluster":
          cmp = a.cluster - b.cluster;
          break;
        case "recencyDays":
          cmp = a.recencyDays - b.recencyDays;
          break;
        case "frequency":
          cmp = a.frequency - b.frequency;
          break;
        case "monetary":
          cmp = a.monetary - b.monetary;
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [labels, search, sortKey, sortDir]);

  // Reset to first page whenever the filter/sort/pageSize changes.
  const filterKey = `${search}|${sortKey}|${sortDir}|${pageSize}`;
  useEffect(() => {
    setPage(0);
  }, [filterKey]);

  const total = processed.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * pageSize;
  const pageRows = processed.slice(start, start + pageSize);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function exportCsv() {
    const header = "CustomerID,Cluster,RecencyDays,Frequency,Monetary";
    const lines = processed.map((r) =>
      [r.customerId, r.cluster, r.recencyDays, r.frequency, r.monetary.toFixed(2)].join(",")
    );
    const csv = [header, ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "customers.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <>
    <Card className="border border-default-200">
      <Card.Header className="flex flex-col gap-3 px-6 pb-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Card.Title className="text-base font-semibold">
            All customers
          </Card.Title>
          <Card.Description className="text-sm text-default-500">
            {total.toLocaleString()} customers · click any row to see why they
            belong to their cluster.
          </Card.Description>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-default-400" />
            <input
              type="search"
              placeholder="Search customer ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full rounded-md border border-default-200 bg-background pl-8 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:w-56"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            isIconOnly
            aria-label="Export visible customers as CSV"
            onPress={exportCsv}
          >
            <Download className="h-4 w-4" />
          </Button>
        </div>
      </Card.Header>
      <Card.Content className="px-0 pb-0 pt-0">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead className="bg-default-100">
              <tr>
                <SortTh
                  label="Customer ID"
                  sortKey="customerId"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                  className="pl-6"
                />
                <SortTh
                  label="Cluster"
                  sortKey="cluster"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                />
                <SortTh
                  label="Recency (days)"
                  sortKey="recencyDays"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                  align="right"
                />
                <SortTh
                  label="Frequency"
                  sortKey="frequency"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                  align="right"
                />
                <SortTh
                  label="Monetary"
                  sortKey="monetary"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                  align="right"
                  className="pr-6"
                />
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-sm text-default-500"
                  >
                    No customers match &ldquo;{search}&rdquo;.
                  </td>
                </tr>
              ) : (
                pageRows.map((r) => {
                  const color = CLUSTER_COLORS[r.cluster % CLUSTER_COLORS.length];
                  return (
                    <tr
                      key={r.customerId}
                      onClick={() => setSelected(r)}
                      className="cursor-pointer border-t border-default-100 transition-colors hover:bg-primary/5"
                    >
                      <td className="px-6 py-2.5 font-mono text-xs text-default-700">
                        {r.customerId}
                      </td>
                      <td className="px-2 py-2.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-default-100 px-2 py-0.5 text-xs font-medium">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          {r.cluster}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-default-700">
                        {r.recencyDays}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-default-700">
                        {r.frequency}
                      </td>
                      <td className="px-6 py-2.5 text-right tabular-nums text-default-700">
                        {fmtNaira(r.monetary)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col gap-3 border-t border-default-200 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-default-500">
            <span>Rows per page</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-8 rounded-md border border-default-200 bg-background px-2 text-xs outline-none focus:border-primary"
            >
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span className="ml-2">
              {total === 0
                ? "0–0 of 0"
                : `${start + 1}–${Math.min(start + pageSize, total)} of ${total.toLocaleString()}`}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              isIconOnly
              isDisabled={safePage === 0}
              onPress={() => setPage((p) => Math.max(0, p - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 text-xs tabular-nums text-default-500">
              {safePage + 1} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              isIconOnly
              isDisabled={safePage >= totalPages - 1}
              onPress={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card.Content>
    </Card>

    {/* Customer detail drawer — slides in from the right */}
    <CustomerDetailSheet
      customer={selected}
      trait={selected ? traitByCluster.get(selected.cluster) : undefined}
      onClose={() => setSelected(null)}
    />
    </>
  );
}

// ---------------------------------------------------------------------------
// CustomerDetailSheet — the "why is this customer in this cluster?" drawer
// ---------------------------------------------------------------------------

function CustomerDetailSheet({
  customer,
  trait,
  onClose,
}: {
  customer: KmeansLabel | null;
  trait: ClusterTrait | undefined;
  onClose: () => void;
}) {
  const explanation = useMemo(() => {
    if (!customer) return null;
    return explainCustomer(customer, trait);
  }, [customer, trait]);

  return (
    <Sheet open={customer !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 font-mono">
            <Info className="h-4 w-4 text-primary" />
            Customer {customer?.customerId}
          </SheetTitle>
          <SheetDescription>
            Why this customer was placed in their cluster.
          </SheetDescription>
        </SheetHeader>

        {customer && explanation && trait ? (
          <div className="space-y-5 px-4 pb-6">
            {/* Cluster badge */}
            <div className="flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-full"
                style={{
                  backgroundColor:
                    CLUSTER_COLORS[customer.cluster % CLUSTER_COLORS.length],
                }}
              />
              <span className="text-sm font-medium">
                Cluster {customer.cluster}
              </span>
              <span className="text-xs text-default-400">
                · {trait.headline}
              </span>
            </div>

            {/* The headline reason */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                Reason
              </p>
              <p className="mt-1 text-sm leading-relaxed text-default-700">
                {explanation.reason}
              </p>
            </div>

            {/* Per-dimension comparison vs the cluster mean */}
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-default-400">
                Compared to cluster average
              </p>
              <div className="space-y-2">
                {explanation.readings.map((r) => (
                  <CustomerReadingRow key={r.dimension} reading={r} />
                ))}
              </div>
            </div>

            {/* Cluster context */}
            <div className="rounded-xl bg-default-100 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-default-400">
                About Cluster {customer.cluster}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-default-600">
                {trait.meaning}
              </p>
              <p className="mt-2 text-xs text-default-400">
                {trait.count.toLocaleString()} customers · {trait.pct.toFixed(1)}%
                of the dataset.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center py-16 text-sm text-default-500">
            No customer selected.
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** One row of the per-dimension comparison in the detail drawer. */
function CustomerReadingRow({
  reading,
}: {
  reading: import("./cluster-traits").CustomerReading;
}) {
  // For recency, lower is "good"; for the others, higher is good.
  const invert = reading.dimension === "Recency";
  const goodBand = invert ? "lower" : "higher";
  const tone =
    reading.band === "average"
      ? "text-default-400"
      : reading.band === goodBand
        ? "text-success"
        : "text-danger";
  return (
    <div className="flex items-center justify-between border-b border-default-100 pb-2 text-sm last:border-0 last:pb-0">
      <span className="text-default-600">{reading.dimension}</span>
      <span className="flex items-center gap-3">
        <span className="tabular-nums text-default-700">
          {reading.dimension === "Monetary"
            ? fmtNaira(reading.value)
            : reading.dimension === "Frequency"
              ? `${reading.value}`
              : `${reading.value}d`}
        </span>
        <span className={`w-16 text-right tabular-nums ${tone}`}>
          {reading.band === "average" ? "≈ avg" : fmtSignedPct(reading.deltaPct)}
        </span>
      </span>
    </div>
  );
}

function SortTh({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  align = "left",
  className,
}: {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const active = sortKey === activeKey;
  const alignClass = align === "right" ? "text-right" : "text-left";
  return (
    <th
      className={`px-2 py-2.5 ${alignClass} text-[11px] font-semibold uppercase tracking-wide text-default-500 ${className ?? ""}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 hover:text-default-800 ${
          align === "right" ? "flex-row-reverse" : ""
        }`}
      >
        {label}
        {active ? (
          dir === "asc" ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" />
        )}
      </button>
    </th>
  );
}

function ScatterTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: { customerId: string; recencyDays: number; frequency: number; monetary: number } }>;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border border-default-200 bg-background px-3 py-2 text-xs shadow-lg">
      <p className="font-mono font-medium text-default-800">{p.customerId}</p>
      <p className="text-default-600">Recency: {p.recencyDays}d</p>
      <p className="text-default-600">Frequency: {p.frequency}</p>
      <p className="text-default-600">Monetary: {fmtNaira(p.monetary)}</p>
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
