import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/api-helpers";
import { runDiagnostics } from "@/lib/segmentation/diagnostics";
import type { RfmRow, DiagnosticsResult } from "@/lib/segmentation/types";

/**
 * GET /api/diagnostics?datasetId=...&kMin=2&kMax=10&seed=42
 *
 * Computes elbow (inertia) + silhouette for k = kMin..kMax on the
 * persisted RFM table. Returns the optimal k (silhouette argmax).
 *
 * This is the heaviest call (~9 k-means runs + 9 silhouette computations)
 * but completes in well under a second for the ~390-customer sample.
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

  const kMin = Math.max(2, Number(url.searchParams.get("kMin") ?? 2));
  const kMax = Math.min(10, Number(url.searchParams.get("kMax") ?? 10));
  const seed = Number(url.searchParams.get("seed") ?? 42);

  // Ownership check
  const dataset = await db.dataset.findFirst({
    where: { id: datasetId, ownerId: session.user.id },
    select: { id: true },
  });
  if (!dataset) {
    return NextResponse.json({ error: "Dataset not found" }, { status: 404 });
  }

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

  const diagnostics: DiagnosticsResult = runDiagnostics(rows, { kMin, kMax, seed });

  return NextResponse.json(diagnostics);
}
