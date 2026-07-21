import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/api-helpers";
import type {
  SegmentResultApiResponse,
  SegmentParams,
  RfmScoredLabel,
  KmeansLabel,
  RfmScoringResult,
  KmeansResult,
} from "@/lib/segmentation/types";

/**
 * GET /api/segments?datasetId=...&method=rfm|kmeans
 *
 * Returns the persisted SegmentResult for the given dataset + method.
 * Used by the segmentation UI to rehydrate the last run on page load.
 */
export async function GET(req: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const datasetId = url.searchParams.get("datasetId")?.trim();
  const method = url.searchParams.get("method")?.trim();

  if (!datasetId) {
    return NextResponse.json({ error: "datasetId is required" }, { status: 400 });
  }
  if (method !== "rfm" && method !== "kmeans") {
    return NextResponse.json(
      { error: "method must be 'rfm' or 'kmeans'" },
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

  const persisted = await db.segmentResult.findUnique({
    where: { datasetId_method: { datasetId, method } },
  });
  if (!persisted) {
    return NextResponse.json(
      { error: `No ${method} result — run it first.` },
      { status: 404 }
    );
  }

  let labels: RfmScoredLabel[] | KmeansLabel[];
  let params: SegmentParams;
  let metrics: RfmScoringResult["metrics"] | KmeansResult["metrics"];
  try {
    labels = JSON.parse(persisted.labels) as RfmScoredLabel[] | KmeansLabel[];
    params = JSON.parse(persisted.params) as SegmentParams;
    metrics = JSON.parse(persisted.metrics) as
      | RfmScoringResult["metrics"]
      | KmeansResult["metrics"];
  } catch {
    return NextResponse.json(
      { error: "Stored segment result is corrupt." },
      { status: 500 }
    );
  }

  const response: SegmentResultApiResponse = {
    id: persisted.id,
    datasetId: persisted.datasetId,
    method,
    params,
    labels,
    metrics,
    createdAt: persisted.createdAt.toISOString(),
  };

  return NextResponse.json(response);
}
