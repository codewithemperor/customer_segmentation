"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@heroui/react";
import { useAppStore } from "@/stores/app-store";

export interface SampleStats {
  rowCount: number;
  customerCount: number;
  cancelledCount: number;
  cancelledPct: number;
  dateMin: string;
  dateMax: string;
  revenue: number;
}

export interface SampleResponse {
  dataset: {
    id: string;
    name: string;
    source: string;
    rowCount: number;
  };
  stats: SampleStats;
}

/**
 * useGenerateSample — generates a deterministic UCI-style sample dataset.
 *
 * Triggers POST /api/datasets/sample with seed 42, activates the new dataset,
 * invalidates the ["datasets"] query, and fires a success toast with stats.
 * Used by the "Generate Sample" AlertDialog in datasets-section.tsx.
 */
export function useGenerateSample() {
  const qc = useQueryClient();
  const setActiveDataset = useAppStore((s) => s.setActiveDataset);

  const mutation = useMutation<SampleResponse, Error, void>({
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
      qc.invalidateQueries({ queryKey: ["datasets"] });
      toast.success("Sample dataset generated", {
        description: `${data.stats.rowCount.toLocaleString()} rows · ${data.stats.customerCount} customers`,
      });
    },
    onError: (err: Error) => {
      toast.danger("Failed to generate sample", {
        description: err.message,
      });
    },
  });

  return {
    mutate: mutation.mutate,
    isPending: mutation.isPending,
    data: mutation.data,
  };
}
