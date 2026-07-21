"use client";

import { Card, Button } from "@heroui/react";
import { Scissors, Database, ArrowRight } from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import { PreprocessPanel } from "./preprocess-panel";
import { RfmPreview } from "./rfm-preview";
import { ScoringPanel } from "./scoring-panel";

/** Segmentation section — top-level container for Phases 3–4. */
export function SegmentationSection() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const setSection = useAppStore((s) => s.setSection);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Scissors className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Segmentation</h1>
          <p className="text-sm text-default-500">
            Clean the data, compute RFM, then score (RFM quintiles) or cluster
            (K-Means++) your customers.
          </p>
        </div>
      </div>

      {/* No active dataset */}
      {!activeDatasetId && (
        <Card className="border border-warning/40 bg-warning-5">
          <Card.Content className="flex flex-col sm:flex-row items-start sm:items-center gap-3 py-5 px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/15 text-warning">
              <Database className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-default-800">
                No active dataset
              </p>
              <p className="text-xs text-default-500">
                Load the sample or upload a CSV in the Datasets section first —
                preprocessing needs transactions to work on.
              </p>
            </div>
            <Button
              size="sm"
              variant="flat"
              color="primary"
              onPress={() => setSection("datasets")}
              endContent={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Go to Datasets
            </Button>
          </Card.Content>
        </Card>
      )}

      {/* Step 1: preprocessing */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <StepBadge n={1} />
          <h2 className="text-sm font-semibold text-default-700">
            Preprocess &amp; compute RFM
          </h2>
        </div>
        <PreprocessPanel />
      </section>

      {/* Step 2: RFM preview */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <StepBadge n={2} />
          <h2 className="text-sm font-semibold text-default-700">
            RFM preview
          </h2>
          <span className="text-xs text-default-400">
            first 20 customers · sortable
          </span>
        </div>
        <RfmPreview />
      </section>

      {/* Step 3: scoring & clustering */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <StepBadge n={3} />
          <h2 className="text-sm font-semibold text-default-700">
            Segment customers
          </h2>
          <span className="text-xs text-default-400">
            RFM quintile scoring · K-Means++ clustering
          </span>
        </div>
        <ScoringPanel />
      </section>
    </div>
  );
}

function StepBadge({ n }: { n: number }) {
  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
      {n}
    </span>
  );
}
