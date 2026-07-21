import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, toDatasetSummary } from "@/lib/api-helpers";
import { generateSampleTransactions, sampleStats } from "@/lib/sample-data";

/** POST /api/datasets/sample — generate + persist the deterministic UCI-style sample. */
export async function POST(req: Request) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { name?: string; seed?: number } = {};
  try {
    body = await req.json();
  } catch {
    // empty body is fine
  }

  const seed = Number.isFinite(body.seed) ? Number(body.seed) : 42;
  const name = body.name?.trim() || `UCI Sample Dataset (seed ${seed})`;
  const rows = generateSampleTransactions(seed);
  const stats = sampleStats(rows);

  // One DB transaction: create dataset + insert all transactions + update counts.
  const dataset = await db.$transaction(async (tx) => {
    const ds = await tx.dataset.create({
      data: {
        name,
        source: "sample",
        ownerId: session.user.id,
        rowCount: stats.rowCount,
        dateMin: stats.dateMin ? new Date(stats.dateMin) : null,
        dateMax: stats.dateMax ? new Date(stats.dateMax) : null,
      },
    });

    // SQLite + Prisma: createMany in batches of 500 to avoid binding limits.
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

  const summary = await toDatasetSummary(dataset, stats.customerCount);
  return NextResponse.json({ dataset: summary, stats }, { status: 201 });
}
