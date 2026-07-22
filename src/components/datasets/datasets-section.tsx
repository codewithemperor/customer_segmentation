"use client";

import { useState } from "react";
import { Button } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import {
  Database,
  UploadCloud,
  Sparkles,
  Loader2,
} from "lucide-react";
import type { DatasetSummary } from "@/lib/types";
import { DatasetsList } from "./datasets-list";
import { CsvUploadContent } from "./csv-upload";
import { useGenerateSample } from "./use-generate-sample";
import { PageHeader } from "@/components/shell/page-header";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

/**
 * DatasetsSection — the library of reusable datasets.
 *
 * Title + description, an action bar (Upload CSV / Generate Sample), and a
 * table of every saved dataset. Datasets persist across runs so any of them
 * can be re-activated and reused from the dashboard workflow.
 */
export function DatasetsSection() {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);

  const generate = useGenerateSample();

  const { data: datasets } = useQuery({
    queryKey: ["datasets"],
    queryFn: async () => {
      const res = await fetch("/api/datasets");
      if (!res.ok) throw new Error("Failed to load datasets");
      const json = await res.json();
      return json.datasets as DatasetSummary[];
    },
  });
  const datasetCount = datasets?.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Database}
        title="Datasets"
        description="Your reusable transaction datasets. Upload a CSV or generate a sample."
        actions={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
              <DialogTrigger asChild>
                <Button
                  color="primary"
                  startContent={<UploadCloud className="h-4 w-4" />}
                >
                  Upload CSV
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <UploadCloud className="h-4 w-4 text-primary" />
                    Upload CSV
                  </DialogTitle>
                  <DialogDescription>
                    Drop a UCI Online Retail–shaped CSV. Required columns:
                    InvoiceNo, StockCode, Description, Quantity, InvoiceDate,
                    UnitPrice, CustomerID, Country. Max 50,000 rows.
                  </DialogDescription>
                </DialogHeader>
                <CsvUploadContent onSuccess={() => setUploadOpen(false)} />
              </DialogContent>
            </Dialog>

            <AlertDialog open={generateOpen} onOpenChange={setGenerateOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  color="primary"
                  startContent={<Sparkles className="h-4 w-4" />}
                >
                  Generate Sample
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Generate a sample dataset?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    This creates a deterministic synthetic dataset resembling
                    the UCI Online Retail dataset: about 3,000 transactions,
                    ~400 customers, a 1-year span, and ~8% cancelled orders. It
                    will be saved to your datasets and activated automatically.
                    Continue?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={generate.isPending}>
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(e) => {
                      e.preventDefault();
                      generate.mutate();
                      setGenerateOpen(false);
                    }}
                    disabled={generate.isPending}
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {generate.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Generating…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Confirm &amp; generate
                      </>
                    )}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        }
      />

      <div>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-default-500">
            All datasets
          </h2>
          <span className="inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-primary/10 px-2 text-[11px] font-semibold text-primary">
            {datasetCount}
          </span>
        </div>
        <DatasetsList />
      </div>
    </div>
  );
}
