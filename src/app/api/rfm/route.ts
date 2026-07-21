import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/api-helpers";
import type { RfmApiResponse, RfmResultData, RfmRow, PreprocessReport } from "@/lib/segmentation/types";

/**
 * GET /api/rfm?datasetId=...
 *
 * Returns the persisted RFM result for the active dataset (or 404 if
 * preprocessing has not been run yet).
 */
export async function GET(req: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const datasetId = url.searchParams.get("datasetId")?.trim();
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

  const persisted = await db.rfmResult.findUnique({
    where: { datasetId },
  });
  if (!persisted) {
    return NextResponse.json(
      { error: "RFM result not found — run preprocessing first." },
      { status: 404 }
    );
  }

  let rows: RfmRow[] = [];
  let report: PreprocessReport;
  try {
    rows = JSON.parse(persisted.rows) as RfmRow[];
    report = JSON.parse(persisted.report) as PreprocessReport;
  } catch {
    return NextResponse.json(
      { error: "Stored RFM result is corrupt." },
      { status: 500 }
    );
  }

  // Recompute lightweight summary stats from rows (cheap; avoids storing
  // a separate stats column in the schema).
  const recencies = rows.map((r) => r.recencyDays);
  const frequencies = rows.map((r) => r.frequency);
  const monetaries = rows.map((r) => r.monetary);
  const stats: RfmResultData["stats"] = {
    meanRecency: round2(avg(recencies)),
    meanFrequency: round2(avg(frequencies)),
    meanMonetary: round2(avg(monetaries)),
    minRecency: rows.length ? Math.min(...recencies) : 0,
    maxRecency: rows.length ? Math.max(...recencies) : 0,
    minFrequency: rows.length ? Math.min(...frequencies) : 0,
    maxFrequency: rows.length ? Math.max(...frequencies) : 0,
    minMonetary: round2(rows.length ? Math.min(...monetaries) : 0),
    maxMonetary: round2(rows.length ? Math.max(...monetaries) : 0),
  };

  const response: RfmApiResponse = {
    id: persisted.id,
    datasetId: persisted.datasetId,
    referenceDate: persisted.referenceDate.toISOString(),
    createdAt: persisted.createdAt.toISOString(),
    report,
    rows,
    stats,
  };

  return NextResponse.json(response);
}

function avg(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

function round2(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}
