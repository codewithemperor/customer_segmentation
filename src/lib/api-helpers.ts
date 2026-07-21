// Server-side API helpers: auth + Prisma serialization.

import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { db } from "./db";
import type { Dataset, Prisma } from "@prisma/client";
import type { DatasetSummary } from "./types";

/** Require an authenticated session; returns the session or null. */
export async function requireSession() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return session;
}

/** Serialize a Prisma Dataset (+ computed customerCount) into a DatasetSummary. */
export async function toDatasetSummary(
  dataset: Dataset & { _count?: { transactions: number } },
  customerCount?: number
): Promise<DatasetSummary> {
  let cc = customerCount;
  if (cc == null) {
    cc = await db.transaction
      .findUnique({
        where: { id: dataset.id },
      })
      .then(() => 0); // not used; real query below
    cc = await db.transaction
      .groupBy({
        by: ["customerId"],
        where: { datasetId: dataset.id },
        _count: { _all: true },
      })
      .then((g) => g.length);
  }
  return {
    id: dataset.id,
    name: dataset.name,
    source: dataset.source as "upload" | "sample",
    ownerId: dataset.ownerId,
    rowCount: dataset.rowCount,
    dateMin: dataset.dateMin ? dataset.dateMin.toISOString() : null,
    dateMax: dataset.dateMax ? dataset.dateMax.toISOString() : null,
    createdAt: dataset.createdAt.toISOString(),
    customerCount: cc,
  };
}

/** Build a Prisma `where` for transaction filtering on the explorer endpoint. */
export function buildTransactionWhere(
  datasetId: string,
  params: { customerId?: string; invoiceNo?: string; country?: string }
): Prisma.TransactionWhereInput {
  const where: Prisma.TransactionWhereInput = { datasetId };
  if (params.customerId && params.customerId.trim()) {
    where.customerId = { contains: params.customerId.trim() };
  }
  if (params.invoiceNo && params.invoiceNo.trim()) {
    where.invoiceNo = { contains: params.invoiceNo.trim() };
  }
  if (params.country && params.country.trim()) {
    where.country = params.country.trim();
  }
  return where;
}

/** Map a client sortBy string to a Prisma orderBy clause. */
export function buildOrderBy(
  sortBy?: string,
  sortDir?: string
): Prisma.TransactionOrderByWithRelationInput {
  const dir = sortDir === "desc" ? "desc" : "asc";
  switch (sortBy) {
    case "invoiceNo":
      return { invoiceNo: dir };
    case "stockCode":
      return { stockCode: dir };
    case "description":
      return { description: dir };
    case "quantity":
      return { quantity: dir };
    case "unitPrice":
      return { unitPrice: dir };
    case "totalPrice":
      return { totalPrice: dir };
    case "customerId":
      return { customerId: dir };
    case "country":
      return { country: dir };
    case "invoiceDate":
    default:
      return { invoiceDate: dir };
  }
}
