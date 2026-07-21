import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, toDatasetSummary } from "@/lib/api-helpers";
import type { NormalizedTransaction } from "@/lib/types";

const MAX_UPLOAD_ROWS = 50_000;

/** POST /api/datasets/upload — persist a CSV (already parsed + validated on client). */
export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { name?: string; rows?: NormalizedTransaction[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = body.name?.trim();
  const rows = body.rows;
  if (!name) {
    return NextResponse.json({ error: "Dataset name is required" }, { status: 400 });
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "No rows provided" }, { status: 400 });
  }
  if (rows.length > MAX_UPLOAD_ROWS) {
    return NextResponse.json(
      { error: `Too many rows (${rows.length}). Maximum is ${MAX_UPLOAD_ROWS}.` },
      { status: 413 }
    );
  }

  // Compute date range from rows (defensive: re-parse dates).
  let dateMin: Date | null = null;
  let dateMax: Date | null = null;
  for (const r of rows) {
    const d = new Date(r.invoiceDate);
    if (Number.isNaN(d.getTime())) continue;
    if (!dateMin || d < dateMin) dateMin = d;
    if (!dateMax || d > dateMax) dateMax = d;
  }

  const dataset = await db.$transaction(async (tx) => {
    const ds = await tx.dataset.create({
      data: {
        name,
        source: "upload",
        ownerId: session.user.id,
        rowCount: rows.length,
        dateMin,
        dateMax,
      },
    });

    const BATCH = 500;
    for (let i = 0; i < rows.length; i += BATCH) {
      const slice = rows.slice(i, i + BATCH);
      await tx.transaction.createMany({
        data: slice.map((r) => ({
          datasetId: ds.id,
          invoiceNo: r.invoiceNo,
          stockCode: r.stockCode,
          description: r.description,
          quantity: r.quantity,
          invoiceDate: new Date(r.invoiceDate),
          unitPrice: r.unitPrice,
          totalPrice: r.totalPrice,
          customerId: r.customerId,
          country: r.country,
          isCancelled: r.isCancelled,
        })),
      });
    }

    return ds;
  });

  const summary = await toDatasetSummary(dataset);
  return NextResponse.json({ dataset: summary }, { status: 201 });
}
