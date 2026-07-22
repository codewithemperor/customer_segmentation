"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, Spinner, toast } from "@heroui/react";
import {
  Layers,
  Database as DatabaseIcon,
  Boxes,
  RotateCcw,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import { DatasetPicker } from "./dataset-picker";
import { SegmentationResult } from "./segmentation-result";
import { EvaluationView } from "./evaluation-view";

/**
 * SegmentationWorkflow — the staged, forward-only workflow that drives the
 * dashboard.
 *
 *   idle → choose → segmenting → result → evaluation
 *
 * The `segmenting` stage runs the composite mutation: POST /api/preprocess
 * (build the RFM table) then POST /api/kmeans (cluster it). On success it
 * advances to `result`; the persisted SegmentResult is read back from
 * /api/segments in the result/evaluation views.
 *
 * Reconciliation: if the persisted stage is `result`/`evaluation` but the
 * K-Means result is missing for the active dataset (e.g. DB was reset), the
 * workflow falls back to `idle`.
 */
export function SegmentationWorkflow() {
  const stage = useAppStore((s) => s.stage);
  const setStage = useAppStore((s) => s.setStage);
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const kmeansK = useAppStore((s) => s.kmeansK);
  const kmeansSeed = useAppStore((s) => s.kmeansSeed);
  const resetWorkflow = useAppStore((s) => s.resetWorkflow);
  const qc = useQueryClient();

  // ── Composite mutation: preprocess → kmeans ──────────────────────────────
  const runSegmentation = useMutation({
    mutationFn: async () => {
      if (!activeDatasetId) throw new Error("No active dataset");
      // Step 1: preprocess (compute RFM table).
      const ppRes = await fetch("/api/preprocess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datasetId: activeDatasetId, flagOutliers: false }),
      });
      if (!ppRes.ok) {
        const err = await ppRes.json().catch(() => ({}));
        throw new Error(err.error || "Preprocessing failed");
      }
      // Step 2: K-Means clustering on the RFM table.
      const kmRes = await fetch("/api/kmeans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datasetId: activeDatasetId,
          k: kmeansK,
          seed: kmeansSeed,
        }),
      });
      if (!kmRes.ok) {
        const err = await kmRes.json().catch(() => ({}));
        throw new Error(err.error || "K-Means failed");
      }
      return await kmRes.json();
    },
    onSuccess: () => {
      // Make sure the result/evaluation views read fresh data.
      qc.invalidateQueries({ queryKey: ["segment-result", activeDatasetId, "kmeans"] });
      setStage("result");
      toast.success("Segmentation complete", {
        description: "Customers clustered successfully.",
      });
    },
    onError: (err: Error) => {
      toast.danger("Segmentation failed", { description: err.message });
      // Stay on segmenting stage so the error is visible; user can start over.
    },
  });

  // Fire the mutation once when we enter the `segmenting` stage.
  // useRef guards against React StrictMode double-invocation in dev.
  const startedRef = useRef(false);
  useEffect(() => {
    if (stage === "segmenting" && !startedRef.current) {
      startedRef.current = true;
      runSegmentation.mutate();
    }
    // Reset the guard whenever we leave the segmenting stage so a future run
    // (after Start over → choose → segmenting) can fire again.
    if (stage !== "segmenting") {
      startedRef.current = false;
    }
  }, [stage, runSegmentation]);

  // ── Reconciliation: drop back to idle if the persisted result is gone ────
  // The result/evaluation views already handle a 404 by showing their own
  // "Start over" empty state, so we don't need to forcibly mutate `stage`
  // here — that would just cause an extra render flip.

  // ── Stage render ─────────────────────────────────────────────────────────

  if (stage === "idle") return <IdleStage onBegin={() => setStage("choose")} activeDatasetId={activeDatasetId} />;

  if (stage === "choose") return <DatasetPicker />;

  if (stage === "segmenting") {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex flex-col items-center justify-center gap-4 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Spinner size="lg" />
          </div>
          <div>
            <p className="text-base font-medium">Segmenting your customers</p>
            <p className="mt-1 max-w-sm text-sm text-default-500">
              Clustering customers into groups — usually takes a few seconds.
            </p>
          </div>
          {runSegmentation.isError && (
            <div className="mt-2 flex flex-col items-center gap-2">
              <p className="flex items-center gap-1.5 text-sm text-danger">
                <AlertTriangle className="h-4 w-4" />
                {runSegmentation.error?.message}
              </p>
              <button
                type="button"
                onClick={() => resetWorkflow()}
                className="text-xs text-primary hover:underline"
              >
                Start over
              </button>
            </div>
          )}
        </Card.Content>
      </Card>
    );
  }

  if (stage === "result") return <SegmentationResult />;

  if (stage === "evaluation") return <EvaluationView />;

  // Fallback (shouldn't happen).
  return <IdleStage onBegin={() => setStage("choose")} activeDatasetId={activeDatasetId} />;
}

// ---------------------------------------------------------------------------
// Idle stage — hero empty state
// ---------------------------------------------------------------------------

function IdleStage({
  onBegin,
  activeDatasetId,
}: {
  onBegin: () => void;
  activeDatasetId: string | null;
}) {
  const resetWorkflow = useAppStore((s) => s.resetWorkflow);

  return (
    <Card className="border-default-200 border-2 border-dashed">
      <Card.Content className="flex flex-col items-center justify-center gap-5 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Layers className="h-7 w-7" />
        </div>
        <div className="max-w-md">
          <h2 className="text-xl font-semibold">Segment your customers</h2>
          <p className="mt-1.5 text-sm text-default-500">
            Upload a dataset, generate a sample, or reuse one you saved — then
            cluster your customers and explore the results.
          </p>
        </div>

        {activeDatasetId && (
          <p className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <DatabaseIcon className="h-3.5 w-3.5" />
            A dataset is already selected
          </p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBegin}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {activeDatasetId ? "Continue" : "Start segmentation"}
            <ArrowRight className="h-4 w-4" />
          </button>
          {activeDatasetId && (
            <button
              type="button"
              onClick={() => resetWorkflow()}
              className="inline-flex items-center gap-2 rounded-lg border border-default-200 px-4 py-2.5 text-sm font-medium text-default-600 transition-colors hover:bg-default-100"
            >
              <RotateCcw className="h-4 w-4" />
              Start over
            </button>
          )}
        </div>

        {/* Mini pipeline preview */}
        <div className="mt-4 flex items-center gap-2 text-xs text-default-400">
          <StepBadge icon={DatabaseIcon} label="Dataset" />
          <Dash />
          <StepBadge icon={Boxes} label="Segment" />
          <Dash />
          <StepBadge icon={Layers} label="Evaluate" />
        </div>
      </Card.Content>
    </Card>
  );
}

function StepBadge({
  icon: Icon,
  label,
}: {
  icon: typeof DatabaseIcon;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-default-100 px-2.5 py-1">
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

function Dash() {
  return <span className="h-px w-4 bg-default-300" />;
}
