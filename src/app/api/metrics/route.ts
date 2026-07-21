import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/api-helpers";
import type {
  RfmRow,
  RfmScoredLabel,
  KmeansLabel,
  SegmentParams,
  EvaluationApiResponse,
  SegmentNarrative,
  RfmEvaluation,
  KmeansEvaluationSummary,
} from "@/lib/segmentation/types";
import {
  evaluateRfm,
  evaluateKmeans,
  buildClusterSummaries,
  buildCrossoverMatrix,
  segmentNarrative,
  SEGMENT_ORDER,
} from "@/lib/segmentation/evaluation";

/**
 * GET /api/metrics?datasetId=...
 *
 * Phase 6 evaluation endpoint. Returns the full evaluation payload:
 *   - rfm:        RFM segment balance + per-segment summaries (or null)
 *   - kmeans:     K-Means intrinsic metrics (inertia, silhouette, DB, CH) +
 *                 per-cluster summaries (or null)
 *   - crossover:  RFM segments × K-Means clusters joint matrix (or null)
 *   - narratives: rule-based description + action per RFM segment
 *
 * The K-Means metrics are recomputed on demand from the persisted RFM table +
 * K-Means labels (centroids are reconstructed from labels — see evaluation.ts).
 * 404 if no RFM table and no segment results exist for the dataset.
 */
export async function GET(req: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const datasetId = url.searchParams.get("datasetId")?.trim();
  if (!datasetId) {
    return NextResponse.json(
      { error: "datasetId is required" },
      { status: 400 }
    );
  }

  // Ownership check
  const dataset = await db.dataset.findFirst({
    where: { id: datasetId, ownerId: session.user.id },
    select: { id: true },
  });
  if (!dataset) {
    return NextResponse.json({ error: "Dataset not found" }, { status: 404 });
  }

  // Load RFM table (needed to reconstruct the K-Means feature matrix) and
  // both segment results in parallel.
  const [rfmResult, rfmSeg, kmeansSeg] = await Promise.all([
    db.rfmResult.findUnique({ where: { datasetId } }),
    db.segmentResult.findUnique({
      where: { datasetId_method: { datasetId, method: "rfm" } },
    }),
    db.segmentResult.findUnique({
      where: { datasetId_method: { datasetId, method: "kmeans" } },
    }),
  ]);

  if (!rfmResult && !rfmSeg && !kmeansSeg) {
    return NextResponse.json(
      { error: "No RFM or segmentation results — run preprocessing first." },
      { status: 404 }
    );
  }

  // Parse the RFM table (source of truth for R/F/M values).
  let rows: RfmRow[] = [];
  if (rfmResult) {
    try {
      rows = JSON.parse(rfmResult.rows) as RfmRow[];
    } catch {
      return NextResponse.json(
        { error: "Stored RFM data is corrupt." },
        { status: 500 }
      );
    }
  }

  // ---- RFM evaluation ----------------------------------------------------
  let rfmEval: RfmEvaluation | null = null;
  let rfmLabels: RfmScoredLabel[] | null = null;
  if (rfmSeg) {
    try {
      rfmLabels = JSON.parse(rfmSeg.labels) as RfmScoredLabel[];
      rfmEval = evaluateRfm(rfmLabels);
    } catch {
      rfmLabels = null;
      rfmEval = null;
    }
  }

  // ---- K-Means evaluation ------------------------------------------------
  let kmeansEval: KmeansEvaluationSummary | null = null;
  let kmeansLabels: KmeansLabel[] | null = null;
  if (kmeansSeg) {
    try {
      kmeansLabels = JSON.parse(kmeansSeg.labels) as KmeansLabel[];
      const params = JSON.parse(kmeansSeg.params) as SegmentParams;
      if (params.method === "kmeans" && rows.length > 0 && kmeansLabels.length > 0) {
        const metrics = evaluateKmeans(rows, kmeansLabels, params.k);
        const clusterSummaries = buildClusterSummaries(kmeansLabels);
        kmeansEval = {
          k: params.k,
          totalCustomers: kmeansLabels.length,
          metrics,
          clusterSummaries,
        };
      }
    } catch {
      kmeansLabels = null;
      kmeansEval = null;
    }
  }

  // ---- Crossover matrix --------------------------------------------------
  const crossover = buildCrossoverMatrix(rfmLabels, kmeansLabels, SEGMENT_ORDER);

  // ---- Rule-based narratives (one per RFM segment present) ---------------
  const narratives: SegmentNarrative[] = rfmEval
    ? rfmEval.segmentSummaries.map((s) => segmentNarrative(s.segment, s))
    : [];

  const response: EvaluationApiResponse = {
    datasetId,
    computedAt: new Date().toISOString(),
    rfm: rfmEval,
    kmeans: kmeansEval,
    crossover,
    narratives,
  };

  return NextResponse.json(response);
}
