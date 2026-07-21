"use client";

import { useState } from "react";
import {
  Button,
  Card,
  toast,
  Modal,
} from "@heroui/react";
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
} from "lucide-react";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useAppStore } from "@/stores/app-store";
import type { DatasetSummary } from "@/lib/types";

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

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
      toast.danger("Delete failed", {
        description: err.message,
      });
    },
  });

  function openDelete(ds: DatasetSummary) {
    setToDelete(ds);
  }

  if (isLoading) {
    return (
      <Card className="border border-default-200">
        <Card.Content className="flex items-center justify-center py-12 gap-2 text-default-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm">Loading datasets…</span>
        </Card.Content>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border border-danger-200">
        <Card.Content className="py-6 px-4 text-sm text-danger">
          {error.message}
        </Card.Content>
      </Card>
    );
  }

  if (!data || data.length === 0) {
    return (
      <Card className="border-dashed border-2 border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-12 gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-default-100">
            <Database className="h-6 w-6 text-default-400" />
          </div>
          <div>
            <p className="text-sm font-medium">No datasets yet</p>
            <p className="text-xs text-default-500 mt-1 max-w-xs">
              Load the UCI-style sample above or upload a CSV to get started.
            </p>
          </div>
        </Card.Content>
      </Card>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3">
        {data.map((ds) => {
          const isActive = ds.id === activeDatasetId;
          return (
            <Card
              key={ds.id}
              className={`border transition-colors ${
                isActive
                  ? "border-primary ring-1 ring-primary/30"
                  : "border-default-200"
              }`}
            >
              <Card.Content className="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        ds.source === "sample"
                          ? "bg-primary/10 text-primary"
                          : "bg-success/10 text-success"
                      }`}
                    >
                      {ds.source === "sample" ? (
                        <Sparkles className="h-5 w-5" />
                      ) : (
                        <Upload className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-sm truncate">{ds.name}</p>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                            <CheckCircle2 className="h-3 w-3" />
                            Active
                          </span>
                        )}
                        <span className="inline-flex items-center rounded-full bg-default-100 px-2 py-0.5 text-[10px] font-medium text-default-500 uppercase">
                          {ds.source}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-default-500">
                        <span className="flex items-center gap-1">
                          <TableIcon className="h-3 w-3" />
                          {ds.rowCount.toLocaleString()} rows
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {ds.customerCount.toLocaleString()} customers
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {fmtDate(ds.dateMin)} – {fmtDate(ds.dateMax)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isActive ? (
                      <Button variant="flat" color="primary" size="sm" isDisabled>
                        <CheckCircle2 className="h-4 w-4" />
                        Active
                      </Button>
                    ) : (
                      <Button
                        variant="flat"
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
                      variant="flat"
                      color="danger"
                      size="sm"
                      isIconOnly
                      aria-label="Delete dataset"
                      onPress={() => openDelete(ds)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card.Content>
            </Card>
          );
        })}
      </div>

      {/* Delete confirm modal — only mounted when there is a pending deletion */}
      {toDelete && (
        <Modal
          defaultOpen
          onOpenChange={(open) => {
            if (!open) setToDelete(null);
          }}
        >
          <Modal.Backdrop />
          <Modal.Container>
            <Modal.Dialog>
              <Modal.Header className="px-6 pt-6 pb-2">
                <Modal.Heading className="text-base font-semibold">
                  Delete dataset?
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="px-6 pb-2">
                <p className="text-sm text-default-600">
                  This will permanently delete{" "}
                  <span className="font-medium text-default-800">
                    {toDelete.name}
                  </span>{" "}
                  and all of its{" "}
                  <span className="font-medium">
                    {toDelete.rowCount.toLocaleString()}
                  </span>{" "}
                  transactions. This action cannot be undone.
                </p>
              </Modal.Body>
              <Modal.Footer className="px-6 pb-6 pt-2 flex gap-2">
                <Button
                  variant="light"
                  onPress={() => setToDelete(null)}
                  isDisabled={deleteMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  color="danger"
                  onPress={() => toDelete && deleteMutation.mutate(toDelete.id)}
                  isDisabled={deleteMutation.isPending}
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Delete
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal>
      )}
    </>
  );
}
