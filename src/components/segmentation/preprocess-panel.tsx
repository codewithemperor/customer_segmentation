"use client";

import { useState } from "react";
import { Button, Card, Spinner, toast } from "@heroui/react";
import {
  Sparkles,
  Play,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/stores/app-store";
import type { RfmApiResponse } from "@/lib/segmentation/types";

/**
 * Preprocessing panel — runs the cleaning pipeline + RFM aggregation
 * and renders the PreprocessReport as a grid of stat cards.
 */
export function PreprocessPanel() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const qc = useQueryClient();
  const [flagOutliers, setFlagOutliers] = useState(false);

  // Load existing RFM result (if preprocessing has been run before).
  const { data, isLoading } = useQuery({
    queryKey: ["rfm", activeDatasetId],
    queryFn: async () => {
      const res = await fetch(`/api/rfm?datasetId=${activeDatasetId}`);
      if (res.status === 404) return null; // not run yet
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load RFM result");
      }
      return (await res.json()) as RfmApiResponse;
    },
    enabled: !!activeDatasetId,
  });

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/preprocess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datasetId: activeDatasetId, flagOutliers }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Preprocessing failed");
      }
      return (await res.json()) as RfmApiResponse;
    },
    onSuccess: (result) => {
      qc.setQueryData(["rfm", activeDatasetId], result);
      toast.success("Preprocessing complete", {
        description: `${result.report.outputRows.toLocaleString()} cleaned rows · ${result.rows.length} customers`,
      });
    },
    onError: (err: Error) => {
      toast.danger("Preprocessing failed", { description: err.message });
    },
  });

  const report = data?.report;
  const isRunning = mutation.isPending;

  return (
    <Card className="border border-default-200">
      <Card.Header className="flex flex-col items-start gap-1 px-6 pt-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <Card.Title className="text-base font-semibold">
            Preprocessing Pipeline
          </Card.Title>
        </div>
        <Card.Description className="text-sm text-default-500">
          Cleans raw transactions (drops cancelled, null-customer, and
          non-positive rows) then aggregates a per-customer RFM table.
          Reference date = max invoice date + 1 day.
        </Card.Description>
      </Card.Header>

      <Card.Content className="px-6 pb-6 pt-2 space-y-4">
        {/* Outlier toggle */}
        <label className="flex items-start gap-2.5 cursor-pointer select-none rounded-lg border border-default-200 bg-default-50/50 px-3 py-2.5">
          <input
            type="checkbox"
            checked={flagOutliers}
            onChange={(e) => setFlagOutliers(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-default-300 text-primary focus:ring-primary/40"
          />
          <span>
            <span className="text-sm font-medium text-default-800">
              Flag monetary outliers (IQR)
            </span>
            <span className="block text-xs text-default-500">
              Customers whose total spend exceeds Q3 + 1.5×IQR are flagged in
              the report. No rows are removed — RFM table is preserved.
            </span>
          </span>
        </label>

        {/* Action */}
        <div className="flex items-center gap-3">
          <Button
            color="primary"
            size="md"
            onPress={() => mutation.mutate()}
            isDisabled={!activeDatasetId || isRunning}
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {isRunning
              ? "Running…"
              : report
                ? "Re-run Preprocessing"
                : "Run Preprocessing & Compute RFM"}
          </Button>
          {!activeDatasetId && (
            <span className="text-xs text-warning flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" />
              Activate a dataset first.
            </span>
          )}
        </div>

        {/* Loading state for initial fetch */}
        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-default-500 py-4">
            <Spinner size="sm" />
            Loading previous result…
          </div>
        )}

        {/* Error from existing-result fetch */}
        {!isLoading && data === null && !isRunning && (
          <div className="rounded-lg border border-dashed border-default-200 px-4 py-6 text-center text-sm text-default-500">
            No preprocessing result yet — click{" "}
            <span className="font-medium text-default-700">Run</span> to start.
          </div>
        )}

        {/* Report cards */}
        {report && !isLoading && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <span className="font-medium text-default-800">
                Last run report
              </span>
              <span className="text-xs text-default-400">
                · {new Date(data.createdAt).toLocaleString("en-GB")}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat
                label="Input rows"
                value={report.inputRows.toLocaleString()}
                tone="default"
              />
              <Stat
                label="Cleaned rows"
                value={report.outputRows.toLocaleString()}
                tone="success"
                hint={`${((report.outputRows / Math.max(1, report.inputRows)) * 100).toFixed(1)}% kept`}
              />
              <Stat
                label="Customers"
                value={`${report.customersOut.toLocaleString()}`}
                hint={`from ${report.customersIn.toLocaleString()}`}
                tone="primary"
              />
              <Stat
                label="Reference date"
                value={new Date(data.referenceDate).toLocaleDateString("en-GB")}
                hint="max + 1 day"
              />
              <Stat
                label="Cancelled dropped"
                value={report.droppedCancelled.toLocaleString()}
                tone="danger"
                hint="InvoiceNo starts with C"
              />
              <Stat
                label="Null customer"
                value={report.droppedNulls.toLocaleString()}
                tone="danger"
                hint="missing CustomerID"
              />
              <Stat
                label="Non-positive"
                value={report.droppedNonPositive.toLocaleString()}
                tone="danger"
                hint="Qty/Price ≤ 0"
              />
              <Stat
                label="Outliers flagged"
                value={report.outliersFlagged.toLocaleString()}
                tone={report.outlierToggle ? "warning" : "default"}
                hint={report.outlierToggle ? "IQR · Q3+1.5×IQR" : "toggle off"}
              />
            </div>

            {/* Date range strip */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-default-600 rounded-lg bg-default-100 px-3 py-2">
              <span className="font-medium text-default-700">Cleaned span:</span>
              <span>
                {report.dateMin
                  ? new Date(report.dateMin).toLocaleDateString("en-GB")
                  : "—"}
              </span>
              <ArrowRight className="h-3 w-3 text-default-400" />
              <span>
                {report.dateMax
                  ? new Date(report.dateMax).toLocaleDateString("en-GB")
                  : "—"}
              </span>
            </div>

            {report.outlierToggle && report.outlierCustomerIds.length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer text-default-500 hover:text-default-700">
                  Show {report.outlierCustomerIds.length} flagged customer IDs
                </summary>
                <div className="mt-2 flex flex-wrap gap-1.5 rounded-lg border border-default-200 bg-default-50 p-3">
                  {report.outlierCustomerIds.map((cid) => (
                    <span
                      key={cid}
                      className="font-mono rounded bg-warning/10 text-warning-700 px-1.5 py-0.5"
                    >
                      {cid}
                    </span>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </Card.Content>
    </Card>
  );
}

function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "success" | "danger" | "warning" | "primary";
}) {
  const toneClasses: Record<string, string> = {
    default: "bg-default-100 text-default-800",
    success: "bg-success-50 text-success-700",
    danger: "bg-danger-50 text-danger-700",
    warning: "bg-warning-50 text-warning-700",
    primary: "bg-primary/10 text-primary",
  };
  return (
    <div className={`rounded-lg px-3 py-2.5 ${toneClasses[tone]}`}>
      <p className="text-[11px] uppercase tracking-wide opacity-70">{label}</p>
      <p className="text-lg font-semibold leading-tight">{value}</p>
      {hint && <p className="text-[11px] opacity-70 mt-0.5">{hint}</p>}
    </div>
  );
}
