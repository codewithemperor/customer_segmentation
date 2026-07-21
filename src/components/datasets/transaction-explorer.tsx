"use client";

import { useEffect, useState } from "react";
import { Card, Button, Spinner } from "@heroui/react";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Inbox,
  Loader2,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAppStore } from "@/stores/app-store";
import type {
  PaginatedTransactions,
  TransactionRow,
} from "@/lib/types";

type SortBy =
  | "invoiceNo"
  | "stockCode"
  | "description"
  | "quantity"
  | "invoiceDate"
  | "unitPrice"
  | "totalPrice"
  | "customerId"
  | "country";
type SortDir = "asc" | "desc";

const PAGE_SIZES = [25, 50, 100];

const COLUMNS: { key: SortBy; label: string; align: "left" | "right"; mono?: boolean }[] = [
  { key: "invoiceNo", label: "Invoice", align: "left", mono: true },
  { key: "stockCode", label: "StockCode", align: "left", mono: true },
  { key: "description", label: "Description", align: "left" },
  { key: "quantity", label: "Qty", align: "right" },
  { key: "invoiceDate", label: "Date", align: "left" },
  { key: "unitPrice", label: "Unit £", align: "right" },
  { key: "totalPrice", label: "Total £", align: "right" },
  { key: "customerId", label: "Customer", align: "left", mono: true },
  { key: "country", label: "Country", align: "left" },
];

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

export function TransactionExplorer() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [customerId, setCustomerId] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [country, setCountry] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("invoiceDate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Debounced filter values (avoid refetch on every keystroke).
  const [debouncedCustomerId, setDebouncedCustomerId] = useState("");
  const [debouncedInvoiceNo, setDebouncedInvoiceNo] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedCustomerId(customerId.trim());
      setDebouncedInvoiceNo(invoiceNo.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [customerId, invoiceNo]);

  // Fetch distinct countries for the filter dropdown.
  const { data: meta } = useQuery({
    queryKey: ["dataset-meta", activeDatasetId],
    queryFn: async () => {
      const res = await fetch(`/api/datasets/${activeDatasetId}`);
      if (!res.ok) throw new Error("Failed to load dataset metadata");
      return (await res.json()) as {
        countries: { country: string; count: number }[];
      };
    },
    enabled: !!activeDatasetId,
  });

  // Fetch paginated transactions.
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: [
      "transactions",
      activeDatasetId,
      page,
      pageSize,
      debouncedCustomerId,
      debouncedInvoiceNo,
      country,
      sortBy,
      sortDir,
    ],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        sortBy,
        sortDir,
      });
      if (debouncedCustomerId) params.set("customerId", debouncedCustomerId);
      if (debouncedInvoiceNo) params.set("invoiceNo", debouncedInvoiceNo);
      if (country) params.set("country", country);
      const res = await fetch(
        `/api/datasets/${activeDatasetId}/transactions?${params.toString()}`
      );
      if (!res.ok) throw new Error("Failed to load transactions");
      return (await res.json()) as PaginatedTransactions;
    },
    enabled: !!activeDatasetId,
  });

  function toggleSort(col: SortBy) {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
    setPage(1);
  }

  if (!activeDatasetId) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to explore its transactions.
          </p>
        </Card.Content>
      </Card>
    );
  }

  return (
    <Card className="border border-default-200">
      <Card.Header className="flex flex-col items-start gap-2 px-6 pt-6">
        <Card.Title className="text-base font-semibold">
          Transaction Explorer
        </Card.Title>
        <Card.Description className="text-sm text-default-500">
          Browse, filter, and sort raw transactions for the active dataset.
        </Card.Description>
      </Card.Header>

      <Card.Content className="px-6 pb-6 pt-2 space-y-3">
        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <FilterInput
            icon={<Search className="h-3.5 w-3.5" />}
            placeholder="Customer ID…"
            value={customerId}
            onChange={setCustomerId}
          />
          <FilterInput
            icon={<Search className="h-3.5 w-3.5" />}
            placeholder="Invoice No…"
            value={invoiceNo}
            onChange={setInvoiceNo}
          />
          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-default-200 bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="">All countries</option>
            {meta?.countries.map((c) => (
              <option key={c.country} value={c.country}>
                {c.country} ({c.count.toLocaleString()})
              </option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div className="rounded-lg border border-default-200 overflow-hidden">
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-xs">
              <thead className="bg-default-100">
                <tr>
                  {COLUMNS.map((col) => {
                    const active = sortBy === col.key;
                    return (
                      <th
                        key={col.key}
                        className={`px-2 py-2 font-medium text-default-600 whitespace-nowrap select-none ${
                          col.align === "right" ? "text-right" : "text-left"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className={`inline-flex items-center gap-1 hover:text-default-900 ${
                            col.align === "right" ? "flex-row-reverse" : ""
                          }`}
                        >
                          {col.label}
                          {active ? (
                            sortDir === "asc" ? (
                              <ArrowUp className="h-3 w-3 text-primary" />
                            ) : (
                              <ArrowDown className="h-3 w-3 text-primary" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 text-default-300" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={COLUMNS.length} className="py-10">
                      <div className="flex items-center justify-center gap-2 text-default-500">
                        <Spinner size="sm" />
                        <span className="text-sm">Loading transactions…</span>
                      </div>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={COLUMNS.length}
                      className="py-8 text-center text-danger text-sm"
                    >
                      {(error as Error).message}
                    </td>
                  </tr>
                ) : !data || data.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={COLUMNS.length}
                      className="py-10 text-center text-default-500 text-sm"
                    >
                      No transactions match the current filters.
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r) => (
                    <TransactionRowView key={r.id} row={r} />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        {data && data.total > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-default-500">
              <span>
                Showing{" "}
                <span className="font-medium text-default-700">
                  {(data.page - 1) * data.pageSize + 1}
                </span>
                –
                <span className="font-medium text-default-700">
                  {Math.min(data.page * data.pageSize, data.total)}
                </span>{" "}
                of{" "}
                <span className="font-medium text-default-700">
                  {data.total.toLocaleString()}
                </span>
              </span>
              {isFetching && (
                <Loader2 className="h-3 w-3 animate-spin text-default-400" />
              )}
              <span className="text-default-300">·</span>
              <label className="flex items-center gap-1">
                Rows:
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded border border-default-200 bg-background px-1.5 py-0.5 text-xs"
                >
                  {PAGE_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="flat"
                isDisabled={page <= 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
                isIconOnly
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs text-default-600 px-2">
                Page <span className="font-medium">{data.page}</span> of{" "}
                <span className="font-medium">{data.totalPages}</span>
              </span>
              <Button
                size="sm"
                variant="flat"
                isDisabled={page >= data.totalPages}
                onPress={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                isIconOnly
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card.Content>
    </Card>
  );
}

function TransactionRowView({ row }: { row: TransactionRow }) {
  const cancelled = row.isCancelled || row.quantity < 0;
  return (
    <tr
      className={`border-t border-default-100 hover:bg-default-50 ${
        cancelled ? "bg-danger-50/40" : ""
      }`}
    >
      <td className="px-2 py-1.5 font-mono text-default-700 whitespace-nowrap">
        {row.invoiceNo}
      </td>
      <td className="px-2 py-1.5 font-mono text-default-700 whitespace-nowrap">
        {row.stockCode}
      </td>
      <td className="px-2 py-1.5 text-default-600 max-w-[220px] truncate">
        {row.description}
      </td>
      <td
        className={`px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${
          cancelled ? "text-danger font-medium" : "text-default-700"
        }`}
      >
        {row.quantity}
      </td>
      <td className="px-2 py-1.5 text-default-600 whitespace-nowrap">
        {fmtDate(row.invoiceDate)}
      </td>
      <td className="px-2 py-1.5 text-right tabular-nums text-default-700 whitespace-nowrap">
        {row.unitPrice.toFixed(2)}
      </td>
      <td
        className={`px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${
          cancelled ? "text-danger font-medium" : "text-default-800 font-medium"
        }`}
      >
        {row.totalPrice.toFixed(2)}
      </td>
      <td className="px-2 py-1.5 font-mono text-default-700 whitespace-nowrap">
        {row.customerId}
      </td>
      <td className="px-2 py-1.5 text-default-600 whitespace-nowrap">
        {row.country}
      </td>
    </tr>
  );
}

function FilterInput({
  icon,
  placeholder,
  value,
  onChange,
}: {
  icon: React.ReactNode;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-default-400 pointer-events-none">
        {icon}
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-default-200 bg-background pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
      />
    </div>
  );
}
