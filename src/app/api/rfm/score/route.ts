import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/api-helpers";
import { scoreRfm } from "@/lib/segmentation/rfmScorer";
import type {
  RfmScoredLabel,
  SegmentResultApiResponse,
  SegmentParams,
  RfmScoringResult,
  RfmRow,
} from "@/lib/segmentation/types";

/**
 * POST /api/rfm/score
 * Body: { datasetId: string }
 *
 * Loads the persisted RFM table for the dataset, runs quintile scoring,
 * and upserts a SegmentResult (method="rfm"). Returns the full result.
 */
export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { datasetId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const datasetId = body?.datasetId?.trim();
  if (!datasetId) {
    return NextResponse.json({ error: "datasetId is required" }, { status: 400 });
  }

  // Ownership check
  const dataset = await db.dataset.findFirst({
    where: { id: datasetId, ownerId: session.user.id },
    select: { id: true },
  });
  if (!dataset) {
    return NextResponse.json({ error: "Dataset not found" }, { status: 404 });
  }

  // Load persisted RFM result
  const rfmResult = await db.rfmResult.findUnique({ where: { datasetId } });
  if (!rfmResult) {
    return NextResponse.json(
      { error: "RFM table not found — run preprocessing first." },
      { status: 409 }
    );
  }

  let rows: RfmRow[];
  try {
    rows = JSON.parse(rfmResult.rows) as RfmRow[];
  } catch {
    return NextResponse.json(
      { error: "Stored RFM data is corrupt." },
      { status: 500 }
    );
  }

  // Score
  const scoring: RfmScoringResult = scoreRfm(rows);

  const params: SegmentParams = { method: "rfm" };

  const persisted = await db.segmentResult.upsert({
    where: { datasetId_method: { datasetId, method: "rfm" } },
    create: {
      datasetId,
      method: "rfm",
      params: JSON.stringify(params),
      labels: JSON.stringify(scoring.labels),
      metrics: JSON.stringify({
        ...scoring.metrics,
        segmentCounts: scoring.segmentCounts,
      }),
    },
    update: {
      params: JSON.stringify(params),
      labels: JSON.stringify(scoring.labels),
      metrics: JSON.stringify({
        ...scoring.metrics,
        segmentCounts: scoring.segmentCounts,
      }),
    },
  });

  const response: SegmentResultApiResponse = {
    id: persisted.id,
    datasetId: persisted.datasetId,
    method: "rfm",
    params,
    labels: scoring.labels as RfmScoredLabel[],
    metrics: { ...scoring.metrics, segmentCounts: scoring.segmentCounts },
    createdAt: persisted.createdAt.toISOString(),
  };

  return NextResponse.json(response);
}
