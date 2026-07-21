import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, toDatasetSummary } from "@/lib/api-helpers";

/** GET /api/datasets/[id] — dataset summary + distinct countries (for filter dropdown). */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const dataset = await db.dataset.findFirst({
    where: { id, ownerId: session.user.id },
  });
  if (!dataset) {
    return NextResponse.json({ error: "Dataset not found" }, { status: 404 });
  }

  const summary = await toDatasetSummary(dataset);

  const countries = await db.transaction
    .groupBy({
      by: ["country"],
      where: { datasetId: id },
      _count: { _all: true },
      orderBy: { country: "asc" },
    })
    .then((rows) =>
      rows
        .filter((r) => r.country)
        .map((r) => ({ country: r.country as string, count: r._count._all }))
    );

  return NextResponse.json({ dataset: summary, countries });
}

/** DELETE /api/datasets/[id] — delete a dataset (cascades to transactions). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const existing = await db.dataset.findFirst({
    where: { id, ownerId: session.user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Dataset not found" }, { status: 404 });
  }

  await db.dataset.delete({ where: { id } });
  return NextResponse.json({ ok: true, id });
}
