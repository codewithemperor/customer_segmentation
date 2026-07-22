"use client";

import { useState } from "react";
import { Button, Card, toast } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import {
  UploadCloud,
  Sparkles,
  Database,
  ArrowRight,
  Users,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import type { DatasetSummary } from "@/lib/types";
import { useAppStore } from "@/stores/app-store";
import { CsvUploadContent } from "@/components/datasets/csv-upload";
import { useGenerateSample } from "@/components/datasets/use-generate-sample";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * DatasetPicker — the "choose a dataset" step of the dashboard workflow.
 *
 * Three paths:
 *   1. Upload CSV       — opens the upload dialog (reuses CsvUploadContent)
 *   2. Generate sample  — creates the UCI-style sample and ACTIVATES it,
 *                         but does NOT auto-start segmentation. The user
 *                         then picks "Use" on the freshly-generated dataset
 *                         to advance to segmentation.
 *   3. Use existing     — click "Use" on any previously saved dataset
 *
 * `advance()` (→ segmenting) only fires on an explicit "Use" click, never
 * automatically from generate/upload-success.
 */
export function DatasetPicker() {
  const setActiveDataset = useAppStore((s) => s.setActiveDataset);
  const setStage = useAppStore((s) => s.setStage);
  const setSection = useAppStore((s) => s.setSection);
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const [uploadOpen, setUploadOpen] = useState(false);

  const generate = useGenerateSample();

  const { data: datasets, isLoading } = useQuery({
    queryKey: ["datasets"],
    queryFn: async () => {
      const res = await fetch("/api/datasets");
      if (!res.ok) throw new Error("Failed to load datasets");
      const json = await res.json();
      return json.datasets as DatasetSummary[];
    },
  });

  /** Move to the segmenting stage once the user explicitly chooses a dataset. */
  function advance(datasetId: string, name: string) {
    setActiveDataset(datasetId);
    toast.success("Dataset selected", { description: name });
    setStage("segmenting");
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Choose a dataset</h2>
        <p className="mt-1 text-sm text-default-500">
          Upload your own, generate a sample, or reuse a saved one.
        </p>
      </div>

      {/* Two option cards: Upload + Generate */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Upload */}
        <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
          <DialogTrigger asChild>
            <button className="group flex flex-col items-start gap-3 rounded-2xl border border-default-200 bg-content1 p-5 text-left transition-all hover:border-primary/40 hover:shadow-sm">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <UploadCloud className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Upload CSV</p>
                <p className="mt-0.5 text-xs text-default-500">
                  Bring your own UCI-shaped transaction file (max 50k rows).
                </p>
              </div>
            </button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <UploadCloud className="h-4 w-4 text-primary" />
                Upload CSV
              </DialogTitle>
              <DialogDescription>
                Required columns: InvoiceNo, StockCode, Description, Quantity,
                InvoiceDate, UnitPrice, CustomerID, Country.
              </DialogDescription>
            </DialogHeader>
            <CsvUploadContent
              onSuccess={(id) => {
                // Don't auto-advance — let the user click "Use" to segment.
                setUploadOpen(false);
                toast.success("Dataset uploaded", {
                  description: "Click “Use” below to segment it.",
                });
              }}
            />
          </DialogContent>
        </Dialog>

        {/* Generate sample — generates + activates, but does NOT auto-advance */}
        <button
          type="button"
          disabled={generate.isPending}
          onClick={() => {
            // useGenerateSample already sets activeDatasetId on success.
            generate.mutate();
          }}
          className="group flex flex-col items-start gap-3 rounded-2xl border border-default-200 bg-content1 p-5 text-left transition-all hover:border-primary/40 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {generate.isPending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Sparkles className="h-5 w-5" />
            )}
          </div>
          <div>
            <p className="font-medium">Generate sample</p>
            <p className="mt-0.5 text-xs text-default-500">
              Create a synthetic UCI-style dataset (~3k rows, ~400 customers).
              You can then pick it below to segment.
            </p>
          </div>
        </button>
      </div>

      {/* Existing datasets quick-pick */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-default-500">
            Use an existing dataset
          </h3>
        </div>

        {isLoading ? (
          <Card className="border border-default-200">
            <Card.Content className="flex items-center justify-center gap-2 py-8 text-default-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm">Loading…</span>
            </Card.Content>
          </Card>
        ) : !datasets || datasets.length === 0 ? (
          <Card className="border-default-200 border-2 border-dashed">
            <Card.Content className="flex flex-col items-center justify-center gap-3 py-8 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-default-100">
                <Database className="h-5 w-5 text-default-400" />
              </div>
              <div>
                <p className="text-sm font-medium">No saved datasets</p>
                <p className="mt-1 text-xs text-default-500">
                  Upload a CSV or generate a sample to get started.
                </p>
              </div>
              <Button
                variant="outline"
                color="primary"
                size="sm"
                endContent={<ArrowRight className="h-3.5 w-3.5" />}
                onPress={() => setSection("datasets")}
              >
                Go to Datasets
              </Button>
            </Card.Content>
          </Card>
        ) : (
          <Card className="border border-default-200">
            <Table>
              <TableHeader>
                <TableRow className="bg-default-100 hover:bg-default-100">
                  <TableHead className="pl-4">Dataset</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead className="text-right">Customers</TableHead>
                  <TableHead className="text-right">Rows</TableHead>
                  <TableHead className="pr-4 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {datasets.map((ds) => {
                  const isActive = ds.id === activeDatasetId;
                  return (
                    <TableRow
                      key={ds.id}
                      className={
                        isActive
                          ? "border-l-2 border-l-primary bg-primary/5"
                          : undefined
                      }
                    >
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {ds.name}
                          </span>
                          {isActive && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                              <CheckCircle2 className="h-3 w-3" />
                              Ready
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center rounded-full bg-default-100 px-2 py-0.5 text-[10px] font-medium uppercase text-default-500">
                          {ds.source}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-sm text-default-700">
                        <span className="flex items-center justify-end gap-1">
                          <Users className="h-3 w-3 text-default-400" />
                          {ds.customerCount.toLocaleString()}
                        </span>
                      </TableCell>
                      <TableCell className="pr-4 text-right tabular-nums text-sm text-default-700">
                        {ds.rowCount.toLocaleString()}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <Button
                          color="primary"
                          size="sm"
                          onPress={() => advance(ds.id, ds.name)}
                        >
                          Use
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </div>
  );
}
