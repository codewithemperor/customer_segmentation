// RFM (Recency · Frequency · Monetary) aggregation — Phase 3, F3.2.
//
// Input: a cleaned transaction list (output of `preprocess()`).
// Output: one RfmRow per customer + a reference date + summary stats.
//
// Definitions (per planning/02-architecture.md §4.2):
//   referenceDate = max(invoiceDate) + 1 day
//   recencyDays   = floor((referenceDate - max(customer.invoiceDate)) / 1 day)
//   frequency     = count(distinct invoiceNo)
//   monetary      = sum(totalPrice)
//
// The function is pure: it doesn't touch the database. The caller
// (/api/preprocess route) is responsible for persisting the result.

import type { CleanTransaction, RfmRow, RfmResultData } from "./types";
import { mean, min, max } from "./stats";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Aggregate cleaned transactions into a per-customer RFM table.
 *
 * Returns null when the input is empty (no reference date can be derived).
 */
export function aggregateRfm(cleaned: CleanTransaction[]): RfmResultData | null {
  if (cleaned.length === 0) return null;

  // Reference date = max invoiceDate + 1 day (so the most recent customer
  // gets a recency of 1, not 0 — matches the UCI convention).
  let maxMs = -Infinity;
  for (const t of cleaned) {
    const ms = new Date(t.invoiceDate).getTime();
    if (Number.isFinite(ms) && ms > maxMs) maxMs = ms;
  }
  if (!Number.isFinite(maxMs)) return null;
  const referenceDate = new Date(maxMs + MS_PER_DAY);

  // Per-customer accumulators.
  const lastPurchaseMs = new Map<string, number>();
  const invoiceSet = new Map<string, Set<string>>();
  const monetary = new Map<string, number>();

  for (const t of cleaned) {
    const cid = t.customerId;
    const ms = new Date(t.invoiceDate).getTime();

    const last = lastPurchaseMs.get(cid);
    if (last === undefined || ms > last) lastPurchaseMs.set(cid, ms);

    let invs = invoiceSet.get(cid);
    if (!invs) {
      invs = new Set<string>();
      invoiceSet.set(cid, invs);
    }
    invs.add(t.invoiceNo);

    monetary.set(cid, (monetary.get(cid) ?? 0) + t.totalPrice);
  }

  const rows: RfmRow[] = [];
  for (const cid of lastPurchaseMs.keys()) {
    const lastMs = lastPurchaseMs.get(cid)!;
    const recencyDays = Math.max(
      0,
      Math.floor((referenceDate.getTime() - lastMs) / MS_PER_DAY)
    );
    rows.push({
      customerId: cid,
      recencyDays,
      frequency: invoiceSet.get(cid)?.size ?? 0,
      monetary: monetary.get(cid) ?? 0,
    });
  }

  // Sort by customerId for deterministic output (helps preview + tests).
  rows.sort((a, b) => (a.customerId < b.customerId ? -1 : a.customerId > b.customerId ? 1 : 0));

  const recencies = rows.map((r) => r.recencyDays);
  const frequencies = rows.map((r) => r.frequency);
  const monetaries = rows.map((r) => r.monetary);

  return {
    referenceDate: referenceDate.toISOString(),
    rows,
    // report is filled in by the caller (preprocess route combines the two)
    report: undefined as unknown as RfmResultData["report"],
    stats: {
      meanRecency: round2(mean(recencies)),
      meanFrequency: round2(mean(frequencies)),
      meanMonetary: round2(mean(monetaries)),
      minRecency: min(recencies),
      maxRecency: max(recencies),
      minFrequency: min(frequencies),
      maxFrequency: max(frequencies),
      minMonetary: round2(min(monetaries)),
      maxMonetary: round2(max(monetaries)),
    },
  };
}

function round2(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}
