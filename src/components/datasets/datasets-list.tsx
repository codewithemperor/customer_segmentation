"use client";

import { useState } from "react";
import { Button, Card, toast } from "@heroui/react";
import {
  Database,
  Trash2,
  CheckCircle2,
  Upload,
  Sparkles,
  Loader2,
  Calendar,
  Users,
  Table as TableIcon,
  Download,
} from "lucide-react";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useAppStore } from "@/stores/app-store";
import type { DatasetSummary } from "@/lib/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/common/confirm-dialog";

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function fmtDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Trigger a CSV download of the dataset via /api/datasets/[id]/download. */
function handleDownload(id: string, name: string) {
  const a = document.createElement("a");
  a.href = `/api/datasets/${id}/download`;
  a.download = `${name.replace(/[^a-z0-9-_]+/gi, "_")}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast.success("Downloading dataset", { description: `${name}.csv` });
}

/**
 * DatasetsList — table of the user's saved datasets.
 *
 * Each row shows the dataset's name (with active badge + source icon), source,
 * row/customer counts, date range, creation date, and row actions (Activate,
 * Download, Delete). The active row is tinted. Reuses the existing query +
 * delete mutation; only the presentation changed (cards → table).
 */
export function DatasetsList() {
  const qc = useQueryClient();
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const setActiveDataset = useAppStore((s) => s.setActiveDataset);
  const [toDelete, setToDelete] = useState<DatasetSummary | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["datasets"],
    queryFn: async () => {
      const res = await fetch("/api/datasets");
      if (!res.ok) throw new Error("Failed to load datasets");
      const json = await res.json();
      return json.datasets as DatasetSummary[];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/datasets/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Delete failed");
      }
    },
    onSuccess: (_void, id) => {
      if (activeDatasetId === id) setActiveDataset(null);
      qc.invalidateQueries({ queryKey: ["datasets"] });
      toast.success("Dataset deleted");
      setToDelete(null);
    },
    onError: (err: Error) => {
      toast.danger("Delete failed", { description: err.message });
    },
  });

  if (isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex items-center justify-center gap-2 py-12 text-default-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm">Loading datasets…</span>
        </Card.Content>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border border-danger-200">
        <Card.Content className="px-4 py-6 text-sm text-danger">
          {error.message}
        </Card.Content>
      </Card>
    );
  }

  if (!data || data.length === 0) {
    return (
      <Card className="border-default-200 border-2 border-dashed">
        <Card.Content className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-default-100">
            <Database className="h-6 w-6 text-default-400" />
          </div>
          <div>
            <p className="text-sm font-medium">No datasets yet</p>
            <p className="mt-1 max-w-xs text-xs text-default-500">
              Load the UCI-style sample above or upload a CSV to get started.
            </p>
          </div>
        </Card.Content>
      </Card>
    );
  }

  return (
    <>
      <Card className="border border-default-200">
        <Table>
          <TableHeader>
            <TableRow className="bg-default-100 hover:bg-default-100">
              <TableHead className="pl-4">Dataset</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Rows</TableHead>
              <TableHead className="text-right">Customers</TableHead>
              <TableHead>Date range</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((ds) => {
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
                  {/* Name + active badge */}
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          ds.source === "sample"
                            ? "bg-primary/10 text-primary"
                            : "bg-success/10 text-success"
                        }`}
                      >
                        {ds.source === "sample" ? (
                          <Sparkles className="h-4 w-4" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {ds.name}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                              <CheckCircle2 className="h-3 w-3" />
                              Active
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <span className="inline-flex items-center rounded-full bg-default-100 px-2 py-0.5 text-[10px] font-medium uppercase text-default-500">
                      {ds.source}
                    </span>
                  </TableCell>

                  <TableCell className="text-right tabular-nums">
                    <span className="flex items-center justify-end gap-1 text-sm text-default-700">
                      <TableIcon className="h-3 w-3 text-default-400" />
                      {ds.rowCount.toLocaleString()}
                    </span>
                  </TableCell>

                  <TableCell className="text-right tabular-nums">
                    <span className="flex items-center justify-end gap-1 text-sm text-default-700">
                      <Users className="h-3 w-3 text-default-400" />
                      {ds.customerCount.toLocaleString()}
                    </span>
                  </TableCell>

                  <TableCell className="text-sm text-default-600">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-default-400" />
                      {fmtDate(ds.dateMin)} – {fmtDate(ds.dateMax)}
                    </span>
                  </TableCell>

                  <TableCell className="text-sm text-default-500">
                    {fmtDateTime(ds.createdAt)}
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="pr-4">
                    <div className="flex items-center justify-end gap-1.5">
                      {isActive ? (
                        <Button
                          variant="outline"
                          color="primary"
                          size="sm"
                          isDisabled
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Active
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          color="primary"
                          size="sm"
                          onPress={() => {
                            setActiveDataset(ds.id);
                            toast.success("Dataset activated", {
                              description: ds.name,
                            });
                          }}
                        >
                          Activate
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        isIconOnly
                        aria-label="Download dataset as CSV"
                        onPress={() => handleDownload(ds.id, ds.name)}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        color="danger"
                        size="sm"
                        isIconOnly
                        aria-label="Delete dataset"
                        onPress={() => setToDelete(ds)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {/* Delete confirm dialog (Radix — portals to body, centers correctly) */}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title="Delete dataset?"
        description={
          toDelete ? (
            <>
              This will permanently delete{" "}
              <span className="font-medium text-foreground">
                {toDelete.name}
              </span>{" "}
              and all of its{" "}
              <span className="font-medium text-foreground">
                {toDelete.rowCount.toLocaleString()}
              </span>{" "}
              transactions. This action cannot be undone.
            </>
          ) : null
        }
        confirmLabel="Delete"
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete.id)}
      />
    </>
  );
}
