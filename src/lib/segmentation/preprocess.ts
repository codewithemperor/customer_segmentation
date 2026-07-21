// Preprocessing pipeline — Phase 3, F3.1.
//
// Pure functions that turn raw persisted transactions into a cleaned
// transaction list + a PreprocessReport. The same module is invoked by the
// `/api/preprocess` route, which then hands the cleaned data to `rfm.ts`.
//
// Pipeline steps (each is a small pure function so they compose + test well):
//   1. Drop rows with null/empty CustomerID
//   2. Drop cancelled transactions (InvoiceNo starts with "C")
//   3. Drop rows with Quantity <= 0 or UnitPrice <= 0
//   4. Normalize InvoiceDate to ISO (already ISO from DB — kept for safety)
//   5. Compute TotalPrice = Quantity * UnitPrice (kept for safety)
//   6. (optional) Flag monetary outliers per-customer using IQR
//
// Step 6 is a FLAG, not a removal — the report records which customers
// exceed Q3 + 1.5*IQR on their summed monetary value, but every customer
// stays in the RFM table. Default is off to preserve data.

import type { CleanTransaction, PreprocessReport } from "./types";
import { percentile, iqr } from "./stats";

/** Raw transaction shape coming from Prisma (subset of fields we need). */
export interface RawTransactionInput {
  invoiceNo: string;
  customerId: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  invoiceDate: Date | string;
  country: string | null;
  isCancelled?: boolean;
}

/** Options for the pipeline. */
export interface PreprocessOptions {
  /** When true, flag (not remove) per-customer monetary outliers via IQR. */
  flagOutliers?: boolean;
}

/** Empty report sentinel — used when the input is empty. */
function emptyReport(outlierToggle: boolean): PreprocessReport {
  return {
    inputRows: 0,
    outputRows: 0,
    customersIn: 0,
    customersOut: 0,
    droppedNulls: 0,
    droppedCancelled: 0,
    droppedNonPositive: 0,
    outliersFlagged: 0,
    outlierCustomerIds: [],
    dateMin: null,
    dateMax: null,
    outlierToggle,
  };
}

/**
 * Run the full preprocessing pipeline.
 *
 * Returns `{ cleaned, report }`. `cleaned` is the array of valid transactions
 * that should be passed to the RFM aggregator.
 */
export function preprocess(
  raw: RawTransactionInput[],
  opts: PreprocessOptions = {}
): { cleaned: CleanTransaction[]; report: PreprocessReport } {
  const flagOutliers = opts.flagOutliers ?? false;

  if (raw.length === 0) {
    return { cleaned: [], report: emptyReport(flagOutliers) };
  }

  const inputCustomerSet = new Set<string>();
  let droppedNulls = 0;
  let droppedCancelled = 0;
  let droppedNonPositive = 0;

  const cleaned: CleanTransaction[] = [];
  let dateMinMs = Infinity;
  let dateMaxMs = -Infinity;

  for (const t of raw) {
    // Step 1: missing CustomerID
    const cid = (t.customerId ?? "").toString().trim();
    if (!cid) {
      droppedNulls++;
      continue;
    }

    // Step 2: cancelled (InvoiceNo starts with "C", or isCancelled flag set)
    const invoiceNo = (t.invoiceNo ?? "").toString();
    if (invoiceNo.toUpperCase().startsWith("C") || t.isCancelled) {
      droppedCancelled++;
      continue;
    }

    // Step 3: non-positive Quantity or UnitPrice
    const qty = Number(t.quantity);
    const price = Number(t.unitPrice);
    if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price <= 0) {
      droppedNonPositive++;
      continue;
    }

    // Track input customer set (counted before any drops)
    inputCustomerSet.add(cid);

    // Steps 4 & 5: normalize date + compute totalPrice
    const dateObj = t.invoiceDate instanceof Date ? t.invoiceDate : new Date(t.invoiceDate);
    const ms = dateObj.getTime();
    if (Number.isFinite(ms)) {
      if (ms < dateMinMs) dateMinMs = ms;
      if (ms > dateMaxMs) dateMaxMs = ms;
    }

    cleaned.push({
      invoiceNo,
      customerId: cid,
      quantity: qty,
      unitPrice: price,
      totalPrice: Number.isFinite(t.totalPrice) ? Number(t.totalPrice) : qty * price,
      invoiceDate: dateObj.toISOString(),
      country: t.country ?? null,
    });
  }

  // Recompute inputCustomerSet from the FULL raw set (so customers dropped
  // entirely by steps 2/3 are still counted in `customersIn`). The loop above
  // added to inputCustomerSet only for rows that passed step 1 — so we need a
  // second pass for accuracy.
  inputCustomerSet.clear();
  for (const t of raw) {
    const cid = (t.customerId ?? "").toString().trim();
    if (cid) inputCustomerSet.add(cid);
  }

  const outputCustomerSet = new Set<string>();
  for (const c of cleaned) outputCustomerSet.add(c.customerId);

  // Step 6 (optional): IQR outlier flag on per-customer monetary sum.
  let outliersFlagged = 0;
  let outlierCustomerIds: string[] = [];
  if (flagOutliers && cleaned.length > 0) {
    const perCustomer = new Map<string, number>();
    for (const c of cleaned) {
      perCustomer.set(c.customerId, (perCustomer.get(c.customerId) ?? 0) + c.totalPrice);
    }
    const monetaryValues = Array.from(perCustomer.values());
    const q1 = percentile(monetaryValues, 25);
    const q3 = percentile(monetaryValues, 75);
    const range = iqr(monetaryValues);
    const threshold = q3 + 1.5 * range;
    outlierCustomerIds = [];
    for (const [cid, m] of perCustomer) {
      if (m > threshold) outlierCustomerIds.push(cid);
    }
    outliersFlagged = outlierCustomerIds.length;
  }

  const report: PreprocessReport = {
    inputRows: raw.length,
    outputRows: cleaned.length,
    customersIn: inputCustomerSet.size,
    customersOut: outputCustomerSet.size,
    droppedNulls,
    droppedCancelled,
    droppedNonPositive,
    outliersFlagged,
    outlierCustomerIds,
    dateMin: Number.isFinite(dateMinMs) ? new Date(dateMinMs).toISOString() : null,
    dateMax: Number.isFinite(dateMaxMs) ? new Date(dateMaxMs).toISOString() : null,
    outlierToggle: flagOutliers,
  };

  return { cleaned, report };
}
