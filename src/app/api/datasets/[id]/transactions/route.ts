import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  requireSession,
  buildTransactionWhere,
  buildOrderBy,
} from "@/lib/api-helpers";
import type { PaginatedTransactions, TransactionRow } from "@/lib/types";

const MAX_PAGE_SIZE = 200;
const DEFAULT_PAGE_SIZE = 50;

/** GET /api/datasets/[id]/transactions — paginated, filterable, sortable. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  // Ownership check.
  const dataset = await db.dataset.findFirst({
    where: { id, ownerId: session.user.id },
    select: { id: true },
  });
  if (!dataset) {
    return NextResponse.json({ error: "Dataset not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const rawPageSize = parseInt(
    url.searchParams.get("pageSize") || String(DEFAULT_PAGE_SIZE),
    10
  );
  const pageSize = Math.min(Math.max(1, rawPageSize), MAX_PAGE_SIZE);

  const customerId = url.searchParams.get("customerId") || undefined;
  const invoiceNo = url.searchParams.get("invoiceNo") || undefined;
  const country = url.searchParams.get("country") || undefined;
  const sortBy = url.searchParams.get("sortBy") || undefined;
  const sortDir = url.searchParams.get("sortDir") || undefined;

  const where = buildTransactionWhere(id, { customerId, invoiceNo, country });
  const orderBy = buildOrderBy(sortBy, sortDir);

  const [total, dbRows] = await Promise.all([
    db.transaction.count({ where }),
    db.transaction.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const rows: TransactionRow[] = dbRows.map((r) => ({
    id: r.id,
    invoiceNo: r.invoiceNo,
    stockCode: r.stockCode,
    description: r.description,
    quantity: r.quantity,
    invoiceDate: r.invoiceDate.toISOString(),
    unitPrice: r.unitPrice,
    totalPrice: r.totalPrice,
    customerId: r.customerId,
    country: r.country,
    isCancelled: r.isCancelled,
  }));

  const result: PaginatedTransactions = {
    rows,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };

  return NextResponse.json(result);
}
