import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/api-helpers";
import { preprocess } from "@/lib/segmentation/preprocess";
import { aggregateRfm } from "@/lib/segmentation/rfm";
import type { RfmApiResponse, RfmResultData } from "@/lib/segmentation/types";

/**
 * POST /api/preprocess
 * Body: { datasetId: string, flagOutliers?: boolean }
 *
 * Runs the preprocessing pipeline on the active dataset's transactions,
 * aggregates the RFM table, persists both into the `RfmResult` table
 * (upsert — one row per dataset), and returns the full result.
 */
export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { datasetId?: string; flagOutliers?: boolean };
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
    select: { id: true, name: true, rowCount: true },
  });
  if (!dataset) {
    return NextResponse.json({ error: "Dataset not found" }, { status: 404 });
  }

  // Load all transactions for this dataset.
  // For the sandbox cap (~50k rows) this is well within memory.
  const raw = await db.transaction.findMany({
    where: { datasetId },
    select: {
      invoiceNo: true,
      customerId: true,
      quantity: true,
      unitPrice: true,
      totalPrice: true,
      invoiceDate: true,
      country: true,
      isCancelled: true,
    },
    // Order isn't important for the pipeline, but a stable order makes the
    // debug log easier to follow.
    orderBy: { invoiceDate: "asc" },
  });

  const { cleaned, report } = preprocess(raw, {
    flagOutliers: body.flagOutliers === true,
  });

  const rfm = aggregateRfm(cleaned);
  if (!rfm) {
    // Persist an empty RfmResult so the UI can show "no usable rows".
    const empty: RfmResultData = {
      referenceDate: new Date().toISOString(),
      rows: [],
      report,
      stats: {
        meanRecency: 0,
        meanFrequency: 0,
        meanMonetary: 0,
        minRecency: 0,
        maxRecency: 0,
        minFrequency: 0,
        maxFrequency: 0,
        minMonetary: 0,
        maxMonetary: 0,
      },
    };
    const persisted = await db.rfmResult.upsert({
      where: { datasetId },
      create: {
        datasetId,
        referenceDate: empty.referenceDate,
        rows: JSON.stringify(empty.rows),
        report: JSON.stringify(empty.report),
      },
      update: {
        referenceDate: empty.referenceDate,
        rows: JSON.stringify(empty.rows),
        report: JSON.stringify(empty.report),
      },
    });
    return NextResponse.json(toApi(persisted, empty));
  }

  // Attach the preprocess report to the RFM payload before persisting.
  const payload: RfmResultData = { ...rfm, report };

  const persisted = await db.rfmResult.upsert({
    where: { datasetId },
    create: {
      datasetId,
      referenceDate: payload.referenceDate,
      rows: JSON.stringify(payload.rows),
      report: JSON.stringify(payload.report),
    },
    update: {
      referenceDate: payload.referenceDate,
      rows: JSON.stringify(payload.rows),
      report: JSON.stringify(payload.report),
    },
  });

  return NextResponse.json(toApi(persisted, payload));
}

/** Shape a persisted Prisma RfmResult + parsed payload into the API response. */
function toApi(
  persisted: {
    id: string;
    datasetId: string;
    referenceDate: Date;
    createdAt: Date;
    rows: string;
    report: string;
  },
  payload: RfmResultData
): RfmApiResponse {
  return {
    id: persisted.id,
    datasetId: persisted.datasetId,
    referenceDate: persisted.referenceDate.toISOString(),
    createdAt: persisted.createdAt.toISOString(),
    report: payload.report,
    rows: payload.rows,
    stats: payload.stats,
  };
}
