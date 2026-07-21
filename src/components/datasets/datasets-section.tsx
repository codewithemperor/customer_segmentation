"use client";

import { SampleLoader } from "./sample-loader";
import { CsvUpload } from "./csv-upload";
import { DatasetsList } from "./datasets-list";
import { TransactionExplorer } from "./transaction-explorer";
import { useAppStore } from "@/stores/app-store";
import { Database, Upload, Sparkles, Table2, Info } from "lucide-react";

/** Datasets section — top-level container for Phase 2 (Data Layer). */
export function DatasetsSection() {
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Database className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Datasets</h1>
          <p className="text-sm text-default-500">
            Load a sample dataset, upload a CSV, and explore raw transactions.
          </p>
        </div>
      </div>

      {/* Step 1: ingest */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <StepBadge n={1} />
          <h2 className="text-sm font-semibold text-default-700">
            Get data into the system
          </h2>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SampleLoader />
          <CsvUpload />
        </div>
        <p className="flex items-start gap-1.5 text-xs text-default-400 px-1">
          <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>
            Tip: start with the sample dataset (deterministic, ~3,000 rows) to
            explore the full pipeline. CSV uploads must follow the UCI Online
            Retail schema shown above.
          </span>
        </p>
      </section>

      {/* Step 2: manage */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <StepBadge n={2} />
          <h2 className="text-sm font-semibold text-default-700">
            Your datasets
          </h2>
          <span className="flex items-center gap-1 text-xs text-default-400">
            <Sparkles className="h-3 w-3" /> sample
            <span className="mx-1">·</span>
            <Upload className="h-3 w-3" /> upload
          </span>
        </div>
        <DatasetsList />
      </section>

      {/* Step 3: explore */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <StepBadge n={3} />
          <h2 className="text-sm font-semibold text-default-700">
            Transaction explorer
          </h2>
          {activeDatasetId ? (
            <span className="flex items-center gap-1 text-xs text-success">
              <Table2 className="h-3 w-3" />
              Active dataset loaded
            </span>
          ) : (
            <span className="text-xs text-warning">
              No active dataset — activate one above.
            </span>
          )}
        </div>
        <TransactionExplorer />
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
