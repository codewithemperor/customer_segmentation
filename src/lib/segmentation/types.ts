// Shared types for the segmentation engine (preprocessing → RFM → K-Means).
//
// These are pure-data types (no Prisma models) so the same shapes flow from
// the lib functions → API JSON → client components without re-mapping.

/** A cleaned, normalized transaction used as input to RFM aggregation. */
export interface CleanTransaction {
  invoiceNo: string;
  customerId: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  invoiceDate: string; // ISO string
  country: string | null;
}

/**
 * Report produced by the preprocessing pipeline. Persisted as JSON in the
 * `RfmResult.report` column so the UI can re-render it without recomputing.
 */
export interface PreprocessReport {
  inputRows: number;
  outputRows: number;
  customersIn: number; // distinct customerIds in input
  customersOut: number; // distinct customerIds after cleaning
  droppedNulls: number; // missing CustomerID
  droppedCancelled: number; // InvoiceNo starts with "C"
  droppedNonPositive: number; // Quantity <= 0 or UnitPrice <= 0
  outliersFlagged: number; // customers flagged as monetary outliers (IQR), 0 if toggle off
  outlierCustomerIds: string[]; // empty when toggle off
  dateMin: string | null; // ISO — min invoiceDate in cleaned set
  dateMax: string | null; // ISO — max invoiceDate in cleaned set
  outlierToggle: boolean; // whether the IQR outlier flag was enabled
}

/** One row of the customer-level RFM table. */
export interface RfmRow {
  customerId: string;
  recencyDays: number;
  frequency: number; // distinct invoice count
  monetary: number; // sum of totalPrice
}

/** Full RFM result payload — persisted as JSON in RfmResult. */
export interface RfmResultData {
  referenceDate: string; // ISO — max(invoiceDate) + 1 day
  rows: RfmRow[];
  report: PreprocessReport;
  /** Quick aggregate stats for the preview header. */
  stats: {
    meanRecency: number;
    meanFrequency: number;
    meanMonetary: number;
    minRecency: number;
    maxRecency: number;
    minFrequency: number;
    maxFrequency: number;
    minMonetary: number;
    maxMonetary: number;
  };
}

/** API response for GET /api/rfm and POST /api/preprocess. */
export interface RfmApiResponse {
  id: string;
  datasetId: string;
  referenceDate: string;
  createdAt: string;
  report: PreprocessReport;
  rows: RfmRow[];
  stats: RfmResultData["stats"];
}

// ---------------------------------------------------------------------------
// Phase 4 — Segmentation Engine types
// ---------------------------------------------------------------------------

/** A customer labelled by RFM quintile scoring. */
export interface RfmScoredLabel {
  customerId: string;
  r: number; // 1–5 (5 = most recent)
  f: number; // 1–5 (5 = most frequent)
  m: number; // 1–5 (5 = highest spend)
  score: string; // 3-digit string, e.g. "555"
  segment: string; // named segment (Champions, Loyal, …)
  recencyDays: number;
  frequency: number;
  monetary: number;
}

/** A customer labelled by K-Means clustering. */
export interface KmeansLabel {
  customerId: string;
  cluster: number; // 0-indexed cluster id
  recencyDays: number;
  frequency: number;
  monetary: number;
}

/** Full result of RFM quintile scoring. */
export interface RfmScoringResult {
  labels: RfmScoredLabel[];
  segmentCounts: Record<string, number>;
  metrics: {
    segmentCount: number;
    entropy: number;
    normalizedEntropy: number; // 0–1 (1 = perfectly balanced)
    gini: number; // 0–1 (0 = perfectly balanced)
  };
}

/** Full result of a K-Means run. */
export interface KmeansResult {
  labels: KmeansLabel[];
  centroids: number[][]; // in standardized log-space
  iterations: number;
  inertia: number; // WCSS
  silhouette: number; // -1..1
  clusterSizes: number[];
  k: number;
  seed: number;
}

/** Elbow + silhouette diagnostics over a range of k. */
export interface DiagnosticsResult {
  elbow: { k: number; inertia: number }[];
  silhouette: { k: number; silhouette: number }[];
  optimalK: number; // argmax silhouette
  computedAt: string; // ISO
}

/** Persisted params for a SegmentResult (discriminated by method). */
export type SegmentParams =
  | { method: "rfm" }
  | { method: "kmeans"; k: number; seed: number; maxIter: number };

/** Unified API response for segment results. */
export interface SegmentResultApiResponse {
  id: string;
  datasetId: string;
  method: "rfm" | "kmeans";
  params: SegmentParams;
  labels: RfmScoredLabel[] | KmeansLabel[];
  metrics: RfmScoringResult["metrics"] | KmeansResult["metrics"];
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Phase 6 — Evaluation & Comparison types
// ---------------------------------------------------------------------------

/** Segment balance metrics — applies to both RFM and K-Means. */
export interface SegmentBalance {
  entropy: number;
  normalizedEntropy: number; // 0–1 (1 = perfectly balanced)
  gini: number; // 0–1 (0 = perfectly balanced)
}

/** Per-segment summary used in the comparison view + narrative cards. */
export interface SegmentSummary {
  segment: string;
  count: number;
  pct: number;
  meanRecency: number;
  meanFrequency: number;
  meanMonetary: number;
}

/** Per-cluster summary used in the comparison view. */
export interface ClusterSummary {
  cluster: number;
  count: number;
  pct: number;
  meanRecency: number;
  meanFrequency: number;
  meanMonetary: number;
}

/** K-Means intrinsic evaluation metrics. */
export interface KmeansEvaluation {
  k: number;
  inertia: number; // WCSS (lower = tighter)
  silhouette: number; // -1..1 (higher = better)
  daviesBouldin: number; // lower = better
  calinskiHarabasz: number; // higher = better
  clusterSizes: number[];
  balance: SegmentBalance;
}

/** RFM evaluation summary. */
export interface RfmEvaluation {
  segmentCount: number;
  totalCustomers: number;
  balance: SegmentBalance;
  segmentSummaries: SegmentSummary[];
}

/** K-Means evaluation summary. */
export interface KmeansEvaluationSummary {
  k: number;
  totalCustomers: number;
  metrics: KmeansEvaluation;
  clusterSummaries: ClusterSummary[];
}

/** Rule-based narrative for a segment. */
export interface SegmentNarrative {
  segment: string;
  description: string;
  action: string;
}

/** Crossover matrix between RFM segments and K-Means clusters. */
export interface CrossoverMatrix {
  segments: string[]; // row labels (canonical order, only present)
  clusters: number[]; // col labels (sorted)
  cells: number[][]; // cells[segmentIdx][clusterIdx] = count
  rowTotals: number[]; // total per segment
  colTotals: number[]; // total per cluster
  total: number; // joint customer count
  dominantClusterPerSegment: {
    segment: string;
    cluster: number;
    count: number;
    pct: number;
  }[];
  dominantSegmentPerCluster: {
    cluster: number;
    segment: string;
    count: number;
    pct: number;
  }[];
}

/** Full evaluation response — GET /api/metrics. */
export interface EvaluationApiResponse {
  datasetId: string;
  computedAt: string; // ISO
  rfm: RfmEvaluation | null;
  kmeans: KmeansEvaluationSummary | null;
  crossover: CrossoverMatrix | null;
  narratives: SegmentNarrative[]; // one per RFM segment present
}
