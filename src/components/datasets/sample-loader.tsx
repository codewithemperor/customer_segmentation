"use client";

import { useState } from "react";
import { Button, Card, toast } from "@heroui/react";
import { Database, Sparkles, Loader2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/stores/app-store";

interface SampleStats {
  rowCount: number;
  customerCount: number;
  cancelledCount: number;
  cancelledPct: number;
  dateMin: string;
  dateMax: string;
  revenue: number;
}

interface SampleResponse {
  dataset: {
    id: string;
    name: string;
    source: string;
    rowCount: number;
  };
  stats: SampleStats;
}

/** "Load UCI-style sample" card — generates a deterministic ~3000-row dataset. */
export function SampleLoader() {
  const qc = useQueryClient();
  const setActiveDataset = useAppStore((s) => s.setActiveDataset);
  const [result, setResult] = useState<SampleStats | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/datasets/sample", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seed: 42 }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to generate sample dataset");
      }
      return (await res.json()) as SampleResponse;
    },
    onSuccess: (data) => {
      setActiveDataset(data.dataset.id);
      setResult(data.stats);
      qc.invalidateQueries({ queryKey: ["datasets"] });
      toast.success("Sample dataset loaded", {
        description: `${data.stats.rowCount.toLocaleString()} rows · ${data.stats.customerCount} customers`,
      });
    },
    onError: (err: Error) => {
      toast.danger("Failed to load sample", {
        description: err.message,
      });
    },
  });

  return (
    <Card className="border border-default-200">
      <Card.Header className="flex flex-col items-start gap-1 px-6 pt-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <Card.Title className="text-base font-semibold">
            UCI-style Sample Dataset
          </Card.Title>
        </div>
        <Card.Description className="text-sm text-default-500">
          Generate a deterministic synthetic dataset resembling the UCI Online
          Retail dataset (~3,000 transactions, ~400 customers, 1-year span,
          ~8% cancelled).
        </Card.Description>
      </Card.Header>
      <Card.Content className="px-6 pb-6 pt-2 space-y-4">
        {result && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Rows" value={result.rowCount.toLocaleString()} />
            <Stat label="Customers" value={result.customerCount.toLocaleString()} />
            <Stat label="Cancelled" value={`${result.cancelledPct.toFixed(1)}%`} />
            <Stat label="Revenue" value={`£${result.revenue.toLocaleString()}`} />
            <Stat
              label="Date range"
              value={`${result.dateMin.slice(0, 10)} → ${result.dateMax.slice(0, 10)}`}
              className="col-span-2 sm:col-span-4"
            />
          </div>
        )}

        <div className="flex items-center gap-3">
          <Button
            color="primary"
            size="md"
            onPress={() => mutation.mutate()}
            isDisabled={mutation.isPending}
          >
            {mutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Database className="h-4 w-4" />
            )}
            {mutation.isPending ? "Generating…" : "Load sample dataset"}
          </Button>
          <span className="text-xs text-default-400">
            Reproducible (seed 42) — safe to regenerate.
          </span>
        </div>
      </Card.Content>
    </Card>
  );
}

function Stat({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={`rounded-lg bg-default-100 px-3 py-2 ${className}`}>
      <p className="text-[11px] uppercase tracking-wide text-default-400">
        {label}
      </p>
      <p className="text-sm font-medium text-default-800 truncate">{value}</p>
    </div>
  );
}
