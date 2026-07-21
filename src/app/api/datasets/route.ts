import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession, toDatasetSummary } from "@/lib/api-helpers";

/** GET /api/datasets — list the current user's datasets (newest first). */
export async function GET() {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const datasets = await db.dataset.findMany({
    where: { ownerId: session.user.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { transactions: true } } },
  });

  const summaries = await Promise.all(
    datasets.map((d) => toDatasetSummary(d))
  );

  return NextResponse.json({ datasets: summaries });
}
