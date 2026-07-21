import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/api-helpers";
import { kmeans } from "@/lib/segmentation/kmeans";
import type {
  KmeansLabel,
  SegmentResultApiResponse,
  SegmentParams,
  KmeansResult,
  RfmRow,
} from "@/lib/segmentation/types";

/**
 * POST /api/kmeans
 * Body: { datasetId: string, k: number, seed?: number, maxIter?: number }
 *
 * Loads the persisted RFM table, runs K-Means++ with the given params,
 * and upserts a SegmentResult (method="kmeans"). Returns the full result
 * including inertia, silhouette, and cluster sizes.
 */
export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    datasetId?: string;
    k?: number;
    seed?: number;
    maxIter?: number;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const datasetId = body?.datasetId?.trim();
  if (!datasetId) {
    return NextResponse.json({ error: "datasetId is required" }, { status: 400 });
  }

  const k = Math.round(body?.k ?? 4);
  if (!Number.isFinite(k) || k < 2 || k > 10) {
    return NextResponse.json(
      { error: "k must be an integer between 2 and 10" },
      { status: 400 }
    );
  }

  const seed = body?.seed ?? 42;
  const maxIter = body?.maxIter ?? 100;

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

  if (rows.length < k) {
    return NextResponse.json(
      { error: `Cannot cluster ${rows.length} customers into ${k} clusters` },
      { status: 400 }
    );
  }

  // Run K-Means
  const result: KmeansResult = kmeans(rows, { k, seed, maxIter });

  const params: SegmentParams = { method: "kmeans", k, seed, maxIter };

  // Persist — store the metrics + cluster sizes (centroids omitted to keep
  // the payload small; they're not needed for the table/diagnostic views).
  const metricsPayload = {
    inertia: result.inertia,
    silhouette: result.silhouette,
    iterations: result.iterations,
    clusterSizes: result.clusterSizes,
    k: result.k,
    seed: result.seed,
  };

  const persisted = await db.segmentResult.upsert({
    where: { datasetId_method: { datasetId, method: "kmeans" } },
    create: {
      datasetId,
      method: "kmeans",
      params: JSON.stringify(params),
      labels: JSON.stringify(result.labels),
      metrics: JSON.stringify(metricsPayload),
    },
    update: {
      params: JSON.stringify(params),
      labels: JSON.stringify(result.labels),
      metrics: JSON.stringify(metricsPayload),
    },
  });

  const response: SegmentResultApiResponse = {
    id: persisted.id,
    datasetId: persisted.datasetId,
    method: "kmeans",
    params,
    labels: result.labels as KmeansLabel[],
    metrics: metricsPayload,
    createdAt: persisted.createdAt.toISOString(),
  };

  return NextResponse.json(response);
}
