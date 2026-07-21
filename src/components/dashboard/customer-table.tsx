"use client";

// F5.6 — Master customer table for the Phase 5 Visualization Dashboard.
//
// Joins the persisted RFM scoring + K-Means clustering results into a single
// per-customer row (mergeCustomerRows) and renders a sortable, paginated,
// filterable, CSV-exportable table. Clicking a row opens a Modal drawer that
// fetches that customer's raw transaction history.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Modal, Spinner, toast } from "@heroui/react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Inbox,
  Search,
} from "lucide-react";

import { useAppStore } from "@/stores/app-store";
import { SEGMENT_ORDER } from "@/lib/segmentation/rfmScorer";
import type {
  KmeansLabel,
  RfmScoredLabel,
  SegmentResultApiResponse,
} from "@/lib/segmentation/types";
import type { PaginatedTransactions } from "@/lib/types";

import {
  buildCustomerCsv,
  clusterColor,
  DashboardCustomerRow,
  downloadCsv,
  fmtMoney,
  mergeCustomerRows,
  segmentColor,
} from "./dashboard-helpers";
import { ErrorRetryCard, SkeletonTable } from "@/components/common/query-state";

type SortKey =
  | "customerId"
  | "recencyDays"
  | "frequency"
  | "monetary"
  | "score"
  | "segment"
  | "cluster";
type SortDir = "asc" | "desc";

const PAGE_SIZES = [25, 50, 100];

export function CustomerTable() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const setSection = useAppStore((s) => s.setSection);

  // --- Local state ----------------------------------------------------------
  const [search, setSearch] = useState("");
  const [segmentFilter, setSegmentFilter] = useState("");
  const [clusterFilter, setClusterFilter] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("monetary");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState<number>(1);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null
  );

  // --- Data: RFM segments ---------------------------------------------------
  const rfmQuery = useQuery({
    queryKey: ["segment-result", activeDatasetId, "rfm"],
    queryFn: async () => {
      const res = await fetch(
        `/api/segments?datasetId=${activeDatasetId}&method=rfm`
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load RFM scoring result");
      }
      return (await res.json()) as SegmentResultApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  // --- Data: K-Means segments ----------------------------------------------
  const kmeansQuery = useQuery({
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

  const rfmLabels = useMemo<RfmScoredLabel[] | null>(
    () =>
      (rfmQuery.data?.labels as RfmScoredLabel[] | undefined) ?? null,
    [rfmQuery.data]
  );
  const kmeansLabels = useMemo<KmeansLabel[] | null>(
    () =>
      (kmeansQuery.data?.labels as KmeansLabel[] | undefined) ?? null,
    [kmeansQuery.data]
  );

  // --- Derived: merged + filter dropdown options ----------------------------
  const merged = useMemo(
    () => mergeCustomerRows(rfmLabels, kmeansLabels),
    [rfmLabels, kmeansLabels]
  );

  const availableSegments = useMemo(() => {
    const present = new Set<string>();
    for (const r of merged) if (r.segment) present.add(r.segment);
    // Sort by canonical segment order (best → worst), only those present.
    return SEGMENT_ORDER.filter((s) => present.has(s));
  }, [merged]);

  const availableClusters = useMemo(() => {
    const present = new Set<number>();
    for (const r of merged) if (r.cluster != null) present.add(r.cluster);
    return [...present].sort((a, b) => a - b);
  }, [merged]);

  // --- Derived: filtered + sorted + paged -----------------------------------
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return merged.filter((r) => {
      if (
        q &&
        !r.customerId.toLowerCase().includes(q)
      )
        return false;
      if (segmentFilter && r.segment !== segmentFilter) return false;
      if (clusterFilter && r.cluster !== Number(clusterFilter)) return false;
      return true;
    });
  }, [merged, search, segmentFilter, clusterFilter]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      switch (sortBy) {
        case "customerId":
          return (
            (a.customerId < b.customerId
              ? -1
              : a.customerId > b.customerId
                ? 1
                : 0) * dir
          );
        case "segment": {
          // Null segments sort last regardless of direction.
          if (a.segment == null && b.segment == null) return 0;
          if (a.segment == null) return 1;
          if (b.segment == null) return -1;
          return (
            (a.segment < b.segment ? -1 : a.segment > b.segment ? 1 : 0) * dir
          );
        }
        case "score": {
          if (a.score == null && b.score == null) return 0;
          if (a.score == null) return 1;
          if (b.score == null) return -1;
          return (parseInt(a.score) - parseInt(b.score)) * dir;
        }
        case "cluster": {
          // Null clusters sort last regardless of direction.
          if (a.cluster == null && b.cluster == null) return 0;
          if (a.cluster == null) return 1;
          if (b.cluster == null) return -1;
          return (a.cluster - b.cluster) * dir;
        }
        case "recencyDays":
        case "frequency":
        case "monetary":
        default:
          return (a[sortBy] - b[sortBy]) * dir;
      }
    });
    return arr;
  }, [filtered, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paged = useMemo(
    () =>
      sorted.slice(
        (currentPage - 1) * pageSize,
        (currentPage - 1) * pageSize + pageSize
      ),
    [sorted, currentPage, pageSize]
  );

  const start =
    filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, filtered.length);

  // --- Sort toggle ----------------------------------------------------------
  function toggleSort(col: SortKey) {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir(col === "customerId" || col === "segment" ? "asc" : "desc");
    }
    setPage(1);
  }

  // --- CSV export (ALL merged rows, not the current page) -------------------
  function handleExport() {
    if (merged.length === 0) return;
    const csv = buildCustomerCsv(merged);
    downloadCsv("customers.csv", csv);
    toast.success(`Exported ${merged.length} rows`);
  }

  // --- Render: state guards -------------------------------------------------
  if (!activeDatasetId) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to view the customer table.
          </p>
        </Card.Content>
      </Card>
    );
  }

  // Final error state — TanStack Query's `retry: 1` (providers.tsx) has
  // already exhausted on at least one of the two segment queries. Refetch
  // both; the non-errored one will just revalidate harmlessly.
  if (rfmQuery.isError || kmeansQuery.isError) {
    return (
      <ErrorRetryCard
        onRetry={() => {
          if (rfmQuery.isError) rfmQuery.refetch();
          if (kmeansQuery.isError) kmeansQuery.refetch();
        }}
        message="Couldn't load segmentation results. Try again."
      />
    );
  }

  const isLoading = rfmQuery.isLoading || kmeansQuery.isLoading;

  if (isLoading) {
    return <SkeletonTable rows={8} cols={8} />;
  }

  if (merged.length === 0) {
    return (
      <Card className="border border-dashed border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-3 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <div>
            <p className="text-sm font-medium text-default-700">
              No segmentation results yet
            </p>
            <p className="text-xs text-default-500 mt-1 max-w-sm">
              Run RFM Scoring and/or K-Means in the Segmentation section to
              populate the customer table.
            </p>
          </div>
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

  // --- Render: main table ---------------------------------------------------
  return (
    <Card className="border border-default-200">
      <Card.Header className="px-6 pt-6 pb-2">
        <Card.Title className="text-base font-semibold">
          Customer Table
        </Card.Title>
        <Card.Description className="text-sm text-default-500">
          {merged.length.toLocaleString()} customers ·{" "}
          {rfmLabels ? "RFM ✓" : "RFM —"}{" "}
          {kmeansLabels ? "· K-Means ✓" : "· K-Means —"}. Click a row to view
          its transaction history.
        </Card.Description>
      </Card.Header>

      <Card.Content className="px-6 pb-6 pt-2 space-y-3">
        {/* Controls row */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[140px]">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-default-400 pointer-events-none">
              <Search className="h-3.5 w-3.5" />
            </span>
            <input
              type="text"
              placeholder="Search customer ID…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-default-200 bg-background pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <select
            value={segmentFilter}
            onChange={(e) => {
              setSegmentFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-default-200 bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="">All segments</option>
            {availableSegments.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {availableClusters.length > 0 && (
            <select
              value={clusterFilter}
              onChange={(e) => {
                setClusterFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-default-200 bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="">All clusters</option>
              {availableClusters.map((c) => (
                <option key={c} value={String(c)}>
                  Cluster {c}
                </option>
              ))}
            </select>
          )}

          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="h-9 rounded-lg border border-default-200 bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {PAGE_SIZES.map((s) => (
              <option key={s} value={s}>
                {s} / page
              </option>
            ))}
          </select>

          <Button
            size="sm"
            variant="flat"
            color="primary"
            startContent={<Download className="h-3.5 w-3.5" />}
            onPress={handleExport}
            isDisabled={merged.length === 0}
          >
            Export CSV
          </Button>
        </div>

        {/* Table */}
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
                    label="R"
                    active={sortBy === "recencyDays"}
                    dir={sortDir}
                    onClick={() => toggleSort("recencyDays")}
                    align="right"
                  />
                  <Th
                    label="F"
                    active={sortBy === "frequency"}
                    dir={sortDir}
                    onClick={() => toggleSort("frequency")}
                    align="right"
                  />
                  <Th
                    label="M (£)"
                    active={sortBy === "monetary"}
                    dir={sortDir}
                    onClick={() => toggleSort("monetary")}
                    align="right"
                  />
                  <Th
                    label="Score"
                    active={sortBy === "score"}
                    dir={sortDir}
                    onClick={() => toggleSort("score")}
                    align="center"
                  />
                  <Th
                    label="Segment"
                    active={sortBy === "segment"}
                    dir={sortDir}
                    onClick={() => toggleSort("segment")}
                  />
                  <Th
                    label="Cluster"
                    active={sortBy === "cluster"}
                    dir={sortDir}
                    onClick={() => toggleSort("cluster")}
                    align="center"
                  />
                </tr>
              </thead>
              <tbody>
                {paged.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-default-500 text-sm"
                    >
                      No customers match the current filters.
                    </td>
                  </tr>
                ) : (
                  paged.map((row, i) => (
                    <CustomerTableRow
                      key={row.customerId}
                      row={row}
                      index={(currentPage - 1) * pageSize + i + 1}
                      onClick={() => setSelectedCustomerId(row.customerId)}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-default-500">
            <span>
              Showing{" "}
              <span className="font-medium text-default-700">{start}</span>–
              <span className="font-medium text-default-700">{end}</span> of{" "}
              <span className="font-medium text-default-700">
                {filtered.length.toLocaleString()}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="flat"
              isDisabled={currentPage <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
              isIconOnly
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs text-default-600 px-2">
              Page <span className="font-medium">{currentPage}</span> of{" "}
              <span className="font-medium">{totalPages}</span>
            </span>
            <Button
              size="sm"
              variant="flat"
              isDisabled={currentPage >= totalPages}
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
              isIconOnly
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card.Content>

      {/* Customer transaction drawer */}
      {selectedCustomerId && (
        <CustomerTxDrawer
          customerId={selectedCustomerId}
          datasetId={activeDatasetId}
          onClose={() => setSelectedCustomerId(null)}
        />
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function CustomerTableRow({
  row,
  index,
  onClick,
}: {
  row: DashboardCustomerRow;
  index: number;
  onClick: () => void;
}) {
  const segColor = row.segment ? segmentColor(row.segment) : "#64748b";
  const clColor =
    row.cluster != null ? clusterColor(row.cluster) : "#64748b";

  return (
    <tr
      onClick={onClick}
      className="border-t border-default-100 hover:bg-default-50 cursor-pointer"
    >
      <td className="px-3 py-1.5 text-default-400 text-xs tabular-nums">
        {index}
      </td>
      <td className="px-3 py-1.5 font-mono text-default-700 whitespace-nowrap">
        {row.customerId}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums text-default-600 whitespace-nowrap">
        {row.recencyDays}d
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums text-default-600 whitespace-nowrap">
        {row.frequency}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums font-medium text-default-800 whitespace-nowrap">
        £{fmtMoney(row.monetary)}
      </td>
      <td className="px-3 py-1.5 text-center whitespace-nowrap">
        {row.score ? (
          <span className="inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums">
            {row.score.split("").map((d, j) => (
              <span
                key={j}
                className={
                  d === "5"
                    ? "text-success"
                    : d === "1"
                      ? "text-danger"
                      : "text-default-700"
                }
              >
                {d}
              </span>
            ))}
          </span>
        ) : (
          <span className="text-default-300">—</span>
        )}
      </td>
      <td className="px-3 py-1.5 whitespace-nowrap">
        {row.segment ? (
          <span
            className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: segColor + "1a",
              color: segColor,
            }}
          >
            {row.segment}
          </span>
        ) : (
          <span className="text-default-300">—</span>
        )}
      </td>
      <td className="px-3 py-1.5 text-center whitespace-nowrap">
        {row.cluster != null ? (
          <span
            className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: clColor + "1a",
              color: clColor,
            }}
          >
            C{row.cluster}
          </span>
        ) : (
          <span className="text-default-300">—</span>
        )}
      </td>
    </tr>
  );
}

function CustomerTxDrawer({
  customerId,
  datasetId,
  onClose,
}: {
  customerId: string;
  datasetId: string;
  onClose: () => void;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["customer-tx", datasetId, customerId],
    queryFn: async () => {
      const res = await fetch(
        `/api/datasets/${datasetId}/transactions?customerId=${customerId}&pageSize=100`
      );
      if (!res.ok) throw new Error("Failed to load transactions");
      return (await res.json()) as PaginatedTransactions;
    },
    enabled: !!customerId,
  });

  const rows = data?.rows ?? [];
  const totalRevenue = rows.reduce(
    (sum, r) => sum + (r.isCancelled ? 0 : r.totalPrice),
    0
  );

  return (
    <Modal
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Modal.Backdrop />
      <Modal.Container>
        <Modal.Dialog className="max-w-4xl">
          <Modal.Header className="px-6 pt-6 pb-2">
            <Modal.Heading className="text-base font-semibold">
              Customer {customerId} — transactions
            </Modal.Heading>
          </Modal.Header>
          <Modal.Body className="px-6 pb-2">
            {isLoading ? (
              <div className="flex items-center justify-center py-10 gap-2 text-sm text-default-500">
                <Spinner size="sm" /> Loading transactions…
              </div>
            ) : error ? (
              <p className="py-8 text-center text-sm text-danger">
                {(error as Error).message}
              </p>
            ) : rows.length === 0 ? (
              <p className="py-8 text-center text-sm text-default-500">
                No transactions found for this customer.
              </p>
            ) : (
              <>
                <p className="text-xs text-default-500 mb-2">
                  <span className="font-medium text-default-700">
                    {data?.total.toLocaleString()}
                  </span>{" "}
                  transactions ·{" "}
                  <span className="font-medium text-default-700">
                    £{fmtMoney(totalRevenue)}
                  </span>{" "}
                  revenue
                  {data && data.total > rows.length && (
                    <>
                      {" "}
                      · showing first{" "}
                      <span className="font-medium text-default-700">
                        {rows.length}
                      </span>
                    </>
                  )}
                </p>

                <div className="rounded-lg border border-default-200 overflow-hidden">
                  <div className="max-h-80 overflow-y-auto scrollbar-thin">
                    <table className="w-full text-xs">
                      <thead className="bg-default-100 sticky top-0">
                        <tr>
                          <th className="px-2 py-2 font-medium text-default-600 text-left whitespace-nowrap">
                            Invoice
                          </th>
                          <th className="px-2 py-2 font-medium text-default-600 text-left whitespace-nowrap">
                            Date
                          </th>
                          <th className="px-2 py-2 font-medium text-default-600 text-left whitespace-nowrap">
                            StockCode
                          </th>
                          <th className="px-2 py-2 font-medium text-default-600 text-left">
                            Description
                          </th>
                          <th className="px-2 py-2 font-medium text-default-600 text-right whitespace-nowrap">
                            Qty
                          </th>
                          <th className="px-2 py-2 font-medium text-default-600 text-right whitespace-nowrap">
                            Unit £
                          </th>
                          <th className="px-2 py-2 font-medium text-default-600 text-right whitespace-nowrap">
                            Total £
                          </th>
                          <th className="px-2 py-2 font-medium text-default-600 text-left whitespace-nowrap">
                            Country
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => {
                          const cancelled = r.isCancelled;
                          return (
                            <tr
                              key={r.id}
                              className={`border-t border-default-100 hover:bg-default-50 ${
                                cancelled ? "bg-danger-50/40" : ""
                              }`}
                            >
                              <td className="px-2 py-1.5 font-mono text-default-700 whitespace-nowrap">
                                {r.invoiceNo}
                              </td>
                              <td className="px-2 py-1.5 text-default-600 whitespace-nowrap">
                                {fmtDate(r.invoiceDate)}
                              </td>
                              <td className="px-2 py-1.5 font-mono text-default-700 whitespace-nowrap">
                                {r.stockCode}
                              </td>
                              <td className="px-2 py-1.5 text-default-600 max-w-[220px] truncate">
                                {r.description ?? "—"}
                              </td>
                              <td
                                className={`px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${
                                  cancelled
                                    ? "text-danger font-medium"
                                    : "text-default-700"
                                }`}
                              >
                                {r.quantity}
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums text-default-700 whitespace-nowrap">
                                {r.unitPrice.toFixed(2)}
                              </td>
                              <td
                                className={`px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${
                                  cancelled
                                    ? "text-danger font-medium"
                                    : "text-default-800 font-medium"
                                }`}
                              >
                                {r.totalPrice.toFixed(2)}
                              </td>
                              <td className="px-2 py-1.5 text-default-600 whitespace-nowrap">
                                {r.country ?? "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </Modal.Body>
          <Modal.Footer className="px-6 pb-6 pt-2">
            <Button variant="flat" onPress={onClose}>
              Close
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
    align === "right"
      ? "text-right"
      : align === "center"
        ? "text-center"
        : "text-left";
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
