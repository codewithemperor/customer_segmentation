// CSV validation and normalization helpers (shared client + server).
//
// The expected CSV shape mirrors the UCI Online Retail dataset:
//   InvoiceNo, StockCode, Description, Quantity, InvoiceDate, UnitPrice,
//   CustomerID, Country

import type {
  CsvTransactionRow,
  CsvValidationResult,
  NormalizedTransaction,
} from "./types";

export const REQUIRED_COLUMNS = [
  "InvoiceNo",
  "StockCode",
  "Description",
  "Quantity",
  "InvoiceDate",
  "UnitPrice",
  "CustomerID",
  "Country",
] as const;

/** Accept a few common alternative header spellings. */
const HEADER_ALIASES: Record<string, string> = {
  invoiceno: "InvoiceNo",
  invoice_no: "InvoiceNo",
  invoice: "InvoiceNo",
  stockcode: "StockCode",
  stock_code: "StockCode",
  sku: "StockCode",
  description: "Description",
  desc: "Description",
  quantity: "Quantity",
  qty: "Quantity",
  invoicedate: "InvoiceDate",
  invoice_date: "InvoiceDate",
  date: "InvoiceDate",
  unitprice: "UnitPrice",
  unit_price: "UnitPrice",
  price: "UnitPrice",
  customerid: "CustomerID",
  customer_id: "CustomerID",
  customer: "CustomerID",
  country: "Country",
};

/** Normalize a raw header row to canonical column names. */
export function normalizeHeaders(headers: string[]): string[] {
  return headers.map((h) => {
    const key = h.trim().toLowerCase().replace(/\s+/g, "_");
    return HEADER_ALIASES[key] ?? h.trim();
  });
}

function parseNumber(value: string): number | null {
  if (value == null) return null;
  const cleaned = value.trim().replace(/,/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseDate(value: string): Date | null {
  if (!value || !value.trim()) return null;
  const trimmed = value.trim();
  // Try ISO first.
  const iso = new Date(trimmed);
  if (!Number.isNaN(iso.getTime())) return iso;
  // Try DD/MM/YYYY or MM/DD/YYYY (assume DD/MM/YYYY for UCI data).
  const m = trimmed.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    let [, d, mo, y, , hh, mm, ss] = m;
    const day = Number(d);
    const month = Number(mo);
    let year = Number(y);
    if (year < 100) year += 2000;
    const date = new Date(
      Date.UTC(year, month - 1, day, Number(hh || 0), Number(mm || 0), Number(ss || 0))
    );
    if (!Number.isNaN(date.getTime())) return date;
  }
  return null;
}

/**
 * Validate and normalize a parsed CSV (array of row objects).
 * Returns a structured result with errors + normalized rows + preview.
 */
export function validateCsv(
  rawRows: Record<string, unknown>[],
  headers: string[]
): CsvValidationResult {
  const errors: string[] = [];
  const normalizedHeaders = normalizeHeaders(headers);
  const missingColumns = REQUIRED_COLUMNS.filter(
    (c) => !normalizedHeaders.includes(c)
  );

  if (missingColumns.length > 0) {
    errors.push(
      `Missing required column(s): ${missingColumns.join(", ")}. ` +
        `Expected columns: ${REQUIRED_COLUMNS.join(", ")}.`
    );
    return { ok: false, errors, missingColumns, rowCount: 0, preview: [], rows: [] };
  }

  if (rawRows.length === 0) {
    errors.push("The CSV file contains no data rows.");
    return { ok: false, errors, missingColumns, rowCount: 0, preview: [], rows: [] };
  }

  const rows: NormalizedTransaction[] = [];
  let skipped = 0;
  const columnIdx: Record<string, number> = {};
  normalizedHeaders.forEach((h, i) => {
    if (!columnIdx[h]) columnIdx[h] = i;
  });

  rawRows.forEach((raw, i) => {
    const get = (col: string) => {
      const idx = columnIdx[col];
      const v = idx != null ? raw[normalizedHeaders[idx]] : raw[col];
      return v == null ? "" : String(v).trim();
    };

    const invoiceNo = get("InvoiceNo");
    const stockCode = get("StockCode");
    const description = get("Description");
    const quantityStr = get("Quantity");
    const invoiceDateStr = get("InvoiceDate");
    const unitPriceStr = get("UnitPrice");
    const customerId = get("CustomerID");
    const country = get("Country");

    const quantity = parseNumber(quantityStr);
    const unitPrice = parseNumber(unitPriceStr);
    const invoiceDate = parseDate(invoiceDateStr);

    if (!invoiceNo || !stockCode || !customerId) {
      skipped++;
      if (skipped <= 3) {
        errors.push(
          `Row ${i + 2}: missing InvoiceNo, StockCode, or CustomerID — skipped.`
        );
      }
      return;
    }
    if (quantity == null || unitPrice == null || invoiceDate == null) {
      skipped++;
      if (skipped <= 3) {
        errors.push(
          `Row ${i + 2}: invalid Quantity, UnitPrice, or InvoiceDate — skipped.`
        );
      }
      return;
    }

    const isCancelled = invoiceNo.toUpperCase().startsWith("C");
    rows.push({
      invoiceNo,
      stockCode,
      description,
      quantity: Math.trunc(quantity),
      invoiceDate: invoiceDate.toISOString(),
      unitPrice,
      totalPrice: Math.round(quantity * unitPrice * 100) / 100,
      customerId,
      country,
      isCancelled,
    });
  });

  if (rows.length === 0) {
    errors.push("No valid rows could be parsed from the CSV.");
    return { ok: false, errors, missingColumns, rowCount: 0, preview: [], rows: [] };
  }

  return {
    ok: true,
    errors,
    missingColumns: [],
    rowCount: rows.length,
    preview: rows.slice(0, 10),
    rows,
  };
}

/** Type guard for the CsvTransactionRow shape (used by client papaparse). */
export function isCsvRow(obj: Record<string, unknown>): obj is CsvTransactionRow {
  return (
    "InvoiceNo" in obj &&
    "StockCode" in obj &&
    "Quantity" in obj &&
    "InvoiceDate" in obj &&
    "UnitPrice" in obj &&
    "CustomerID" in obj
  );
}
