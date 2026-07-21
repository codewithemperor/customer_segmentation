"use client";

import { useState, useMemo } from "react";
import { Button, Card, Spinner, toast } from "@heroui/react";
import {
  Play,
  Loader2,
  Award,
  Inbox,
  TrendingUp,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { useAppStore } from "@/stores/app-store";
import type {
  SegmentResultApiResponse,
  RfmScoredLabel,
} from "@/lib/segmentation/types";
import { SEGMENT_DESCRIPTIONS, SEGMENT_ORDER } from "@/lib/segmentation/rfmScorer";
import {
  buildSegmentDistribution,
  SEGMENT_COLORS,
  fmtMoney,
} from "./segment-helpers";

type SortKey = "customerId" | "segment" | "score" | "recencyDays" | "frequency" | "monetary";
type SortDir = "asc" | "desc";

const PREVIEW_SIZE = 25;

/**
 * RFM Scoring view — runs quintile scoring, shows segment distribution
 * chart + segment summary cards + a sortable scored-customer preview.
 */
export function RfmScoringView() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const qc = useQueryClient();
  const [sortBy, setSortBy] = useState<SortKey>("monetary");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Load existing RFM scoring result
  const { data, isLoading } = useQuery({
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

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/rfm/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datasetId: activeDatasetId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "RFM scoring failed");
      }
      return (await res.json()) as SegmentResultApiResponse;
    },
    onSuccess: (result) => {
      qc.setQueryData(["segment-result", activeDatasetId, "rfm"], result);
      const labels = result.labels as RfmScoredLabel[];
      toast.success("RFM scoring complete", {
        description: `${labels.length} customers scored across ${SEGMENT_ORDER.filter((s) => labels.some((l) => l.segment === s)).length} segments`,
      });
    },
    onError: (err: Error) => {
      toast.danger("RFM scoring failed", { description: err.message });
    },
  });

  const labels = (data?.labels as RfmScoredLabel[] | undefined) ?? [];
  const metrics = data?.metrics as
    | {
        segmentCount: number;
        entropy: number;
        normalizedEntropy: number;
        gini: number;
        segmentCounts: Record<string, number>;
      }
    | undefined;

  const distribution = useMemo(
    () => buildSegmentDistribution(labels),
    [labels]
  );

  const previewRows = useMemo(() => {
    if (!labels.length) return [];
    const sorted = [...labels].sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortBy === "customerId") {
        return a.customerId < b.customerId ? -dir : a.customerId > b.customerId ? dir : 0;
      }
      if (sortBy === "segment") {
        return a.segment < b.segment ? -dir : a.segment > b.segment ? dir : 0;
      }
      if (sortBy === "score") {
        return (parseInt(a.score) - parseInt(b.score)) * dir;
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
      setSortDir(col === "customerId" || col === "segment" ? "asc" : "desc");
    }
  }

  if (!activeDatasetId) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-10 gap-2 text-center">
          <Inbox className="h-8 w-8 text-default-400" />
          <p className="text-sm text-default-500">
            Activate a dataset to run RFM scoring.
          </p>
        </Card.Content>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Run bar */}
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col sm:flex-row items-start sm:items-center gap-3 py-4 px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
            <Award className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-default-800">RFM Quintile Scoring</p>
            <p className="text-xs text-default-500">
              Bins each dimension into 1–5 by percentile (R inverted), maps the
              3-digit score to a named segment.
            </p>
          </div>
          <Button
            color="primary"
            size="md"
            onPress={() => mutation.mutate()}
            isDisabled={mutation.isPending}
          >
            {mutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {mutation.isPending
              ? "Scoring…"
              : data
                ? "Re-run RFM Scoring"
                : "Run RFM Scoring"}
          </Button>
        </Card.Content>
      </Card>

      {isLoading && (
        <Card className="border border-default-200">
          <Card.Content className="flex items-center justify-center py-8 gap-2 text-sm text-default-500">
            <Spinner size="sm" /> Loading previous result…
          </Card.Content>
        </Card>
      )}

      {!isLoading && !data && !mutation.isPending && (
        <Card className="border border-dashed border-default-200">
          <Card.Content className="py-8 text-center text-sm text-default-500">
            No RFM scoring result yet — click{" "}
            <span className="font-medium text-default-700">Run RFM Scoring</span>{" "}
            to label every customer.
          </Card.Content>
        </Card>
      )}

      {/* Results */}
      {data && metrics && labels.length > 0 && (
        <>
          {/* Balance metrics strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MiniStat label="Customers" value={labels.length.toLocaleString()} />
            <MiniStat label="Segments" value={String(metrics.segmentCount)} />
            <MiniStat
              label="Norm. entropy"
              value={metrics.normalizedEntropy.toFixed(3)}
              hint="1 = balanced"
            />
            <MiniStat
              label="Gini"
              value={metrics.gini.toFixed(3)}
              hint="0 = balanced"
            />
          </div>

          {/* Segment distribution chart */}
          <Card className="border border-default-200">
            <Card.Header className="px-6 pt-6 pb-2">
              <Card.Title className="text-base font-semibold">
                Segment Distribution
              </Card.Title>
              <Card.Description className="text-sm text-default-500">
                {labels.length.toLocaleString()} customers across{" "}
                {distribution.length} segments.
              </Card.Description>
            </Card.Header>
            <Card.Content className="px-6 pb-6 pt-2">
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={distribution}
                    layout="vertical"
                    margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
                  >
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      className="text-default-500"
                    />
                    <YAxis
                      type="category"
                      dataKey="segment"
                      width={130}
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      className="text-default-600"
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(148,163,184,0.1)" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload as {
                          segment: string;
                          count: number;
                          pct: number;
                        };
                        return (
                          <div className="rounded-lg border border-default-200 bg-background px-3 py-2 text-xs shadow-lg">
                            <p className="font-medium text-default-800">
                              {d.segment}
                            </p>
                            <p className="text-default-600">
                              {d.count.toLocaleString()} customers ({d.pct.toFixed(1)}%)
                            </p>
                            <p className="text-default-400 mt-1 max-w-48">
                              {SEGMENT_DESCRIPTIONS[d.segment]}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                      {distribution.map((d) => (
                        <Cell key={d.segment} fill={d.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Segment legend with counts */}
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {distribution.map((d) => (
                  <div
                    key={d.segment}
                    className="flex items-center gap-2 text-xs rounded px-2 py-1 hover:bg-default-50"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: d.color }}
                    />
                    <span className="font-medium text-default-700 flex-1 truncate">
                      {d.segment}
                    </span>
                    <span className="tabular-nums text-default-600">
                      {d.count.toLocaleString()}
                    </span>
                    <span className="tabular-nums text-default-400 w-12 text-right">
                      {d.pct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </Card.Content>
          </Card>

          {/* Scored customer preview */}
          <Card className="border border-default-200">
            <Card.Header className="px-6 pt-6 pb-2">
              <Card.Title className="text-base font-semibold">
                Scored Customers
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
                            <span className="inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums">
                              {l.score.split("").map((d, j) => (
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
                          </td>
                          <td className="px-3 py-1.5 whitespace-nowrap">
                            <span
                              className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs font-medium"
                              style={{
                                backgroundColor:
                                  (SEGMENT_COLORS[l.segment] ?? "#64748b") + "1a",
                                color: SEGMENT_COLORS[l.segment] ?? "#64748b",
                              }}
                            >
                              {l.segment}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-default-600 whitespace-nowrap">
                            {l.recencyDays}d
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
