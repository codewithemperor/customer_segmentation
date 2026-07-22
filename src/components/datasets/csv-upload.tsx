"use client";

import { useState } from "react";
import { Button, Card, toast } from "@heroui/react";
import {
  UploadCloud,
  FileText,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import Papa from "papaparse";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/stores/app-store";
import { validateCsv } from "@/lib/csv";
import type { CsvValidationResult, NormalizedTransaction } from "@/lib/types";

const PREVIEW_COLUMNS = [
  "InvoiceNo",
  "StockCode",
  "Description",
  "Quantity",
  "InvoiceDate",
  "UnitPrice",
  "CustomerID",
  "Country",
] as const;

export interface CsvUploadContentProps {
  /**
   * Called after a successful import. Lets the host (e.g. a Dialog) close
   * itself once the dataset has been persisted and activated.
   */
  onSuccess?: (datasetId: string) => void;
}

/**
 * CsvUploadContent — the inner upload UI (drop zone, validation, preview,
 * confirm). Renders WITHOUT a Card wrapper so it can be embedded inside a
 * shadcn Dialog. The Card-wrapped version for legacy consumers is `CsvUpload`.
 */
export function CsvUploadContent({ onSuccess }: CsvUploadContentProps) {
  const qc = useQueryClient();
  const setActiveDataset = useAppStore((s) => s.setActiveDataset);

  const [datasetName, setDatasetName] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [validation, setValidation] = useState<CsvValidationResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const uploadMutation = useMutation({
    mutationFn: async (rows: NormalizedTransaction[]) => {
      const res = await fetch("/api/datasets/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: datasetName || fileName || "Uploaded CSV",
          rows,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Upload failed");
      }
      return res.json();
    },
    onSuccess: (data: { dataset: { id: string } }) => {
      setActiveDataset(data.dataset.id);
      qc.invalidateQueries({ queryKey: ["datasets"] });
      toast.success("Dataset uploaded", {
        description: `${validation?.rowCount.toLocaleString() || ""} rows imported`,
      });
      reset();
      onSuccess?.(data.dataset.id);
    },
    onError: (err: Error) => {
      toast.danger("Upload failed", {
        description: err.message,
      });
    },
  });

  function reset() {
    setDatasetName("");
    setFileName(null);
    setValidation(null);
  }

  function handleFile(file: File) {
    setParsing(true);
    setValidation(null);
    setFileName(file.name);
    if (!datasetName) setDatasetName(file.name.replace(/\.csv$/i, ""));

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      complete: (results) => {
        const headers = results.meta.fields || [];
        const rows = (results.data as Record<string, unknown>[]).filter(
          (r) => Object.keys(r).length > 0
        );
        const v = validateCsv(rows, headers);
        setValidation(v);
        setParsing(false);
        if (v.ok) {
          toast.info("CSV parsed", {
            description: `${v.rowCount.toLocaleString()} valid rows ready to import`,
          });
        }
      },
      error: (err) => {
        setParsing(false);
        toast.danger("CSV parse error", {
          description: err.message,
        });
      },
    });
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.toLowerCase().endsWith(".csv")) {
      handleFile(file);
    } else {
      toast.danger("Invalid file", {
        description: "Please drop a .csv file",
      });
    }
  }

  function confirmImport() {
    if (!validation?.ok || !validation.rows.length) return;
    uploadMutation.mutate(validation.rows);
  }

  return (
    <div className="space-y-4">
      {/* Drop zone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center cursor-pointer transition-colors ${
          dragOver
            ? "border-primary bg-primary/5"
            : "border-default-200 hover:border-default-300 hover:bg-default-50"
        }`}
      >
        <input
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
        {parsing ? (
          <Loader2 className="h-7 w-7 text-primary animate-spin" />
        ) : (
          <UploadCloud className="h-7 w-7 text-default-400" />
        )}
        <span className="text-sm font-medium text-default-700">
          {parsing
            ? "Parsing…"
            : fileName
              ? fileName
              : "Click to select or drop a .csv file"}
        </span>
        <span className="text-xs text-default-400">
          Max 50,000 rows · UCI Online Retail schema
        </span>
      </label>

      {/* Validation result */}
      {validation && !validation.ok && (
        <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-danger">
            <XCircle className="h-4 w-4" />
            CSV validation failed
          </div>
          <ul className="text-xs text-danger space-y-0.5 pl-6 list-disc">
            {validation.errors.slice(0, 6).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
            {validation.errors.length > 6 && (
              <li>…and {validation.errors.length - 6} more.</li>
            )}
          </ul>
        </div>
      )}

      {/* Preview */}
      {validation && validation.ok && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-success">
            <CheckCircle2 className="h-4 w-4" />
            {validation.rowCount.toLocaleString()} valid rows parsed
          </div>

          <div className="rounded-lg border border-default-200 overflow-hidden">
            <div className="flex items-center gap-2 bg-default-100 px-3 py-2 text-xs text-default-600">
              <FileText className="h-3.5 w-3.5" />
              Preview (first {Math.min(10, validation.preview.length)} rows)
            </div>
            <div className="overflow-x-auto scrollbar-thin max-h-64">
              <table className="w-full text-xs">
                <thead className="bg-default-50 sticky top-0">
                  <tr>
                    {PREVIEW_COLUMNS.map((c) => (
                      <th
                        key={c}
                        className="px-2 py-1.5 text-left font-medium text-default-500 whitespace-nowrap"
                      >
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {validation.preview.map((r, i) => (
                    <tr key={i} className="border-t border-default-100">
                      <td className="px-2 py-1.5 font-mono text-default-700 whitespace-nowrap">
                        {r.invoiceNo}
                      </td>
                      <td className="px-2 py-1.5 font-mono text-default-700 whitespace-nowrap">
                        {r.stockCode}
                      </td>
                      <td className="px-2 py-1.5 text-default-600 max-w-[200px] truncate">
                        {r.description}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${
                          r.quantity < 0 ? "text-danger" : "text-default-700"
                        }`}
                      >
                        {r.quantity}
                      </td>
                      <td className="px-2 py-1.5 text-default-600 whitespace-nowrap">
                        {r.invoiceDate.slice(0, 10)}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-default-700 whitespace-nowrap">
                        {r.unitPrice.toFixed(2)}
                      </td>
                      <td className="px-2 py-1.5 font-mono text-default-700 whitespace-nowrap">
                        {r.customerId}
                      </td>
                      <td className="px-2 py-1.5 text-default-600 whitespace-nowrap">
                        {r.country}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dataset name + confirm */}
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <input
              type="text"
              value={datasetName}
              onChange={(e) => setDatasetName(e.target.value)}
              placeholder="Dataset name"
              className="flex-1 rounded-lg border border-default-200 bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            <Button
              color="primary"
              onPress={confirmImport}
              isDisabled={uploadMutation.isPending || !datasetName.trim()}
            >
              {uploadMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {uploadMutation.isPending ? "Importing…" : "Confirm & import"}
            </Button>
            <Button
              variant="ghost"
              onPress={reset}
              isDisabled={uploadMutation.isPending}
            >
              Reset
            </Button>
          </div>
          {validation.errors.length > 0 && (
            <div className="flex items-start gap-2 text-xs text-warning">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>
                {validation.errors.length} row(s) were skipped during parsing
                (shown in console). Valid rows:{" "}
                {validation.rowCount.toLocaleString()}.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * CsvUpload — Card-wrapped legacy version of the upload UI. Kept for any
 * callers that want the full framed card (none in-tree as of this commit, but
 * the datasets-section now uses `CsvUploadContent` inside a shadcn Dialog
 * instead).
 */
export function CsvUpload() {
  return (
    <Card className="border border-default-200">
      <Card.Header className="flex flex-col items-start gap-1 px-6 pt-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UploadCloud className="h-5 w-5" />
          </div>
          <Card.Title className="text-base font-semibold">Upload CSV</Card.Title>
        </div>
        <Card.Description className="text-sm text-default-500">
          Drop a UCI Online Retail–shaped CSV. Required columns: InvoiceNo,
          StockCode, Description, Quantity, InvoiceDate, UnitPrice, CustomerID,
          Country.
        </Card.Description>
      </Card.Header>
      <Card.Content className="px-6 pb-6 pt-2">
        <CsvUploadContent />
      </Card.Content>
    </Card>
  );
}
