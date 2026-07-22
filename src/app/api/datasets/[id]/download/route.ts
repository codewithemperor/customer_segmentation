import { NextResponse } from "next/server";
import Papa from "papaparse";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/api-helpers";

/** GET /api/datasets/[id]/download — stream the dataset's transactions as a CSV. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  // Ownership-scoped lookup.
  const dataset = await db.dataset.findFirst({
    where: { id, ownerId: session.user.id },
    select: { id: true, name: true, rowCount: true },
  });
  if (!dataset) {
    return NextResponse.json({ error: "Dataset not found" }, { status: 404 });
  }

  // Datasets are small (<50k rows per upload validation), so a single findMany
  // is fine — no streaming needed.
  const rows = await db.transaction.findMany({
    where: { datasetId: id },
    orderBy: { invoiceDate: "asc" },
    select: {
      invoiceNo: true,
      stockCode: true,
      description: true,
      quantity: true,
      invoiceDate: true,
      unitPrice: true,
      customerId: true,
      country: true,
    },
  });

  const csv = Papa.unparse({
    fields: [
      "InvoiceNo",
      "StockCode",
      "Description",
      "Quantity",
      "InvoiceDate",
      "UnitPrice",
      "CustomerID",
      "Country",
    ],
    data: rows.map((r) => ({
      InvoiceNo: r.invoiceNo,
      StockCode: r.stockCode,
      Description: r.description ?? "",
      Quantity: r.quantity,
      InvoiceDate: r.invoiceDate.toISOString(),
      UnitPrice: r.unitPrice,
      CustomerID: r.customerId,
      Country: r.country ?? "",
    })),
  });

  const safeName =
    dataset.name.replace(/[^a-z0-9-_]+/gi, "_").replace(/^_+|_+$/g, "") ||
    "dataset";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeName}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
