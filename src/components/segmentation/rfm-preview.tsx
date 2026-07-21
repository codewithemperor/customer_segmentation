"use client";

import { useMemo, useState } from "react";
import { Card, Spinner } from "@heroui/react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Inbox,
  Users,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAppStore } from "@/stores/app-store";
import type { RfmApiResponse } from "@/lib/segmentation/types";

type SortKey = "customerId" | "recencyDays" | "frequency" | "monetary";
type SortDir = "asc" | "desc";

const PREVIEW_SIZE = 20;

/**
 * RFM preview — first 20 customers from the persisted RFM table, with
 * sortable columns and a summary-stats header. Read-only.
 */
export function RfmPreview() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const [sortBy, setSortBy] = useState<SortKey>("monetary");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const { data, isLoading, error } = useQuery({
    queryKey: ["rfm", activeDatasetId],
    queryFn: async () => {
      const res = await fetch(`/api/rfm?datasetId=${activeDatasetId}`);
      if (res.status === 404) return null;
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load RFM result");
      }
      return (await res.json()) as RfmApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  const previewRows = useMemo(() => {
    if (!data?.rows?.length) return [];
    const sorted = [...data.rows].sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortBy === "customerId") {
        return a.customerId < b.customerId ? -dir : a.customerId > b.customerId ? dir : 0;
      }
      const av = a[sortBy];
      const bv = b[sortBy];
      return (av - bv) * dir;
    });
    return sorted.slice(0, PREVIEW_SIZE);
  }, [data, sortBy, sortDir]);

  function toggleSort(col: SortKey) {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir(col === "customerId" ? "asc" : "desc");
    }
  }

  if (!activeDatasetId) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to preview its RFM table.
          </p>
        </Card.Content>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex items-center justify-center py-10 gap-2 text-sm text-default-500">
          <Spinner size="sm" />
          Loading RFM preview…
        </Card.Content>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="py-6 text-center text-sm text-danger">
          {(error as Error).message}
        </Card.Content>
      </Card>
    );
  }

  if (!data || data.rows.length === 0) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            No RFM rows yet — run preprocessing above.
          </p>
        </Card.Content>
      </Card>
    );
  }

  const stats = data.stats;

  return (
    <Card className="border border-default-200">
      <Card.Header className="flex flex-col items-start gap-1 px-6 pt-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </div>
          <Card.Title className="text-base font-semibold">
            RFM Preview
          </Card.Title>
        </div>
        <Card.Description className="text-sm text-default-500">
          One row per customer. Showing first {PREVIEW_SIZE} of{" "}
          {data.rows.length.toLocaleString()} · reference date{" "}
          {new Date(data.referenceDate).toLocaleDateString("en-GB")}.
        </Card.Description>
      </Card.Header>

      <Card.Content className="px-6 pb-6 pt-2 space-y-3">
        {/* Summary stats row */}
        <div className="grid grid-cols-3 gap-2">
          <StatBlock
            label="Recency (days)"
            mean={stats.meanRecency}
            min={stats.minRecency}
            max={stats.maxRecency}
          />
          <StatBlock
            label="Frequency"
            mean={stats.meanFrequency}
            min={stats.minFrequency}
            max={stats.maxFrequency}
          />
          <StatBlock
            label="Monetary (£)"
            mean={stats.meanMonetary}
            min={stats.minMonetary}
            max={stats.maxMonetary}
            money
          />
        </div>

        {/* Table */}
        <div className="rounded-lg border border-default-200 overflow-hidden">
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm">
              <thead className="bg-default-100">
                <tr>
                  <Th label="#" />
                  <Th
                    label="Customer ID"
                    active={sortBy === "customerId"}
                    dir={sortDir}
                    onClick={() => toggleSort("customerId")}
                    mono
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
                {previewRows.map((r, i) => (
                  <tr
                    key={r.customerId}
                    className="border-t border-default-100 hover:bg-default-50"
                  >
                    <td className="px-3 py-1.5 text-default-400 text-xs tabular-nums">
                      {i + 1}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-default-700 whitespace-nowrap">
                      {r.customerId}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-default-700 whitespace-nowrap">
                      {r.recencyDays}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-default-700 whitespace-nowrap">
                      {r.frequency}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums font-medium text-default-800 whitespace-nowrap">
                      {r.monetary.toLocaleString("en-GB", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="text-xs text-default-400">
          Tip: sorting changes the preview order. The full{" "}
          {data.rows.length.toLocaleString()}-row table is used downstream for
          scoring and clustering — this view is just a sanity check.
        </p>
      </Card.Content>
    </Card>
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
  align?: "left" | "right";
  mono?: boolean;
}) {
  return (
    <th
      className={`px-3 py-2 font-medium text-default-600 whitespace-nowrap select-none ${
        align === "right" ? "text-right" : "text-left"
      } ${mono ? "font-mono font-medium" : ""}`}
    >
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={`inline-flex items-center gap-1 hover:text-default-900 ${
            align === "right" ? "flex-row-reverse" : ""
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

function StatBlock({
  label,
  mean,
  min,
  max,
  money = false,
}: {
  label: string;
  mean: number;
  min: number;
  max: number;
  money?: boolean;
}) {
  const fmt = (n: number) =>
    money
      ? n.toLocaleString("en-GB", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : n.toLocaleString("en-GB");
  return (
    <div className="rounded-lg bg-default-100 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-default-400">
        {label}
      </p>
      <p className="text-base font-semibold text-default-800">
        μ {fmt(mean)}
      </p>
      <p className="text-[11px] text-default-500 mt-0.5">
        min {fmt(min)} · max {fmt(max)}
      </p>
    </div>
  );
}
