# Evaluation Metrics & Testing Plan

This document defines (a) the quantitative evaluation of the segmentation system and
(b) the end-to-end testing/verification prompts used to confirm the system works.

---

## 1. Evaluation Metrics

The project brief requires "appropriate metrics" to evaluate performance and effectiveness.
We split evaluation into **intrinsic** (clustering quality) and **business** (segment usefulness).

### 1.1 Intrinsic Clustering Quality (K-Means)
| Metric | Formula (intuition) | Direction |
|---|---|---|
| **Inertia / WCSS** | Σ of squared distances of points to their centroid | lower = tighter clusters |
| **Silhouette coefficient** | mean of `(b − a)/max(a,b)`; a=intra, b=nearest-cluster dist | higher (−1..1) = better separated |
| **Davies–Bouldin index** | mean of max `((σ_i+σ_j)/d(c_i,c_j))` over cluster pairs | lower = better |
| **Calinski–Harabasz index** | between-cluster dispersion / within-cluster dispersion (× df) | higher = better |

All four are implemented in `src/lib/segmentation/metrics.ts` and surfaced on the
Evaluation page for the latest K-Means run.

### 1.2 Optimal-k Selection
- **Elbow method**: plot inertia vs k (2..10); pick the k at the "elbow" (max second derivative).
- **Silhouette method**: pick the k that maximizes average silhouette.
- The dashboard shows both and lets the user pick; a "Use optimal k" button uses the silhouette argmax.

### 1.3 Segment Quality (applies to both RFM and K-Means)
| Metric | Meaning |
|---|---|
| **Segment count** | how many non-empty segments produced |
| **Segment balance — Entropy** | `H = −Σ p_i·log p_i`, normalized by `log(k)` → 0..1; 1 = perfectly balanced |
| **Segment balance — Gini** | `1 − Σ p_i²`; higher = more balanced |
| **Largest segment share** | `max(p_i)`; flag if > 0.6 (one cluster dominates) |

### 1.4 Business Effectiveness (qualitative + quantitative)
| Aspect | How evaluated |
|---|---|
| **Interpretability** | Each segment has a plain-English profile (mean R/F/M + count + named label). RFM segments are rule-defined; K-Means clusters are profiled by their centroid. |
| **Actionability** | Each segment gets a suggested marketing action (rule-based for RFM, LLM-assisted for K-Means). |
| **Differentiation** | Ratio of between-segment variance to within-segment variance for monetary value (a proxy for "are the segments meaningfully different in value?"). |
| **Stability** | Re-running K-Means with a different seed → adjusted Rand index (ARI) between labelings, to show robustness. |

### 1.5 RFM vs K-Means Comparison
- **Crossover matrix**: for each K-Means cluster, the % breakdown of RFM segments it contains.
  Reveals whether data-driven clusters align with rule-based segments.
- **Side-by-side metric table**: # segments, balance, top segment, mean monetary per segment.
- **Narrative**: 2-sentence LLM-generated description per segment (cached).

### 1.6 System Performance (non-functional)
| Aspect | Target |
|---|---|
| Preprocessing (3k rows) | < 300ms |
| RFM aggregation (3k rows) | < 200ms |
| K-Means k=4, 3k rows | < 800ms |
| Full diagnostics (elbow + silhouette, k=2..10) | < 5s |
| Dashboard initial load (cached results) | < 1.5s |
| Lint (`bun run lint`) | 0 errors |

---

## 2. Test Plan

This is a student project; we do **not** write unit test files (per project convention).
Instead we use:

1. **Static checks**: `bun run lint` after each phase.
2. **Runtime checks**: watch `/home/z/my-project/dev.log` for errors/hydration warnings.
3. **End-to-end verification**: Agent Browser prompts below (mandatory per project rules).

### 2.1 Agent Browser End-to-End Verification Prompts

These are the golden-path flows that MUST pass before declaring a phase / the project done.
Run them in order on the running dev server (port 3000).

#### Prompt A — Auth & Shell
```
1. Open the app at "/".
2. Verify the sign-in screen renders (email + password fields, submit button).
3. Sign in with admin@segment.local / password123.
4. Confirm the dashboard shell loads: sidebar (Dashboard, Datasets, Segmentation,
   Evaluation, About), top bar with user avatar + theme toggle, and a sticky footer
   at the bottom of the viewport.
5. Toggle dark mode; confirm it applies.
6. Sign out; confirm redirect back to sign-in.
```
**Pass criteria:** No console errors; footer sticks to bottom; layout holds at 375px & 1440px.

#### Prompt B — Data Ingestion
```
1. Sign in. Go to Datasets.
2. Click "Load UCI-style sample dataset".
3. Confirm a dataset appears in the table with ~3,000 rows and a 1-year date range.
4. Click "Activate" on it; confirm it becomes the active dataset (highlighted, shown in top bar).
5. Open the Transaction Explorer; confirm paginated rows render, and a filter by
   CustomerID narrows the list.
```
**Pass criteria:** Sample data loads in < 3s; row count is realistic; filters work.

#### Prompt C — Preprocessing & RFM
```
1. Go to Segmentation.
2. Click "Run Preprocessing".
3. Confirm a PreprocessReport shows: input rows, cleaned rows, cancelled removed (~8%),
   nulls removed.
4. Confirm an RFM preview table renders (first ~20 customers) with positive recency,
   frequency, monetary values.
```
**Pass criteria:** Report numbers add up; RFM values are sensible (recency 0–365, frequency ≥1, monetary >0).

#### Prompt D — RFM Scoring
```
1. On Segmentation, select method "RFM Scoring" and click "Run".
2. Confirm every customer in the results table has a 3-digit score and a named segment
   (Champions / Loyal / At Risk / ... / Lost).
3. Confirm at least 3 distinct named segments exist for the sample data.
```
**Pass criteria:** No null labels; ≥3 segments; Champions segment non-empty.

#### Prompt E — K-Means
```
1. Select method "K-Means".
2. Click "Use optimal k (silhouette)"; confirm the k slider updates to the suggested value.
3. Click "Run".
4. Confirm cluster labels (0..k-1) appear per customer; all k clusters are non-empty.
5. Re-run with k=3 and confirm labels update.
```
**Pass criteria:** All clusters non-empty; re-running with a different k updates labels; converges < 100 iterations.

#### Prompt F — Diagnostics
```
1. On the Segmentation page (or Diagnostics section), confirm the Elbow chart and
   Silhouette chart render with 9 points each (k=2..10).
2. Confirm the silhouette-max k is annotated.
```
**Pass criteria:** Charts render; values are monotonic-ish (inertia decreases, silhouette has a peak).

#### Prompt G — Dashboard
```
1. Go to Dashboard.
2. Confirm KPI cards show real numbers (Total Customers, Revenue, Avg R/F/M, # segments).
3. Toggle the Segment Distribution chart between RFM and K-Means; confirm it updates.
4. Confirm the RFM Heatmap renders (segments × R/F/M with color).
5. Confirm the Cluster Scatter renders with points colored by cluster.
6. Confirm the Customer Table: filter by a segment, sort a column, paginate, then
   click "Export CSV" and confirm a file downloads.
```
**Pass criteria:** All widgets populated with real data; toggle/filter/sort/paginate/export all work.

#### Prompt H — Evaluation
```
1. Go to Evaluation.
2. Confirm metrics display for both methods: K-Means (inertia, silhouette, DB, CH),
   and balance (entropy, Gini) for both.
3. Confirm the Crossover Matrix renders (RFM segments × K-Means clusters).
4. (If LLM enabled) confirm each segment card shows a 2-sentence description.
5. Click "Export evaluation report"; confirm a JSON file downloads.
```
**Pass criteria:** All metrics compute and are finite; matrix renders; export downloads.

#### Prompt I — Responsive & Footer Audit
```
1. Resize to 375px width (mobile).
2. Confirm sidebar collapses to a hamburger sheet; all content reflows; no horizontal scroll.
3. On a short page (e.g., About), confirm footer sits at the bottom of the viewport.
4. On a long page (e.g., Dashboard), confirm footer is pushed below content (no overlap).
```
**Pass criteria:** Mobile layout intact; sticky-footer rule satisfied on both short and long pages.

#### Prompt J — Error & Edge States
```
1. Sign out and try to hit /api/datasets directly → expect 401.
2. With no active dataset, go to Dashboard → expect an empty state with a CTA.
3. Upload a CSV missing required columns → expect a clear validation error, no partial import.
4. Run K-Means with k=2 → confirm it works (min valid k).
```
**Pass criteria:** All four edge cases handled gracefully with clear feedback.

### 2.2 Pass/Fail Rule
A phase is "done" only when:
- `bun run lint` is clean, AND
- The relevant Agent Browser prompts pass, AND
- No new errors appear in `/home/z/my-project/dev.log` during the run.

---

## 3. Evaluation Report (for the write-up)

The Evaluation page's "Export evaluation report" produces a JSON like:

```json
{
  "dataset": { "name": "...", "rows": 3000, "customers": 412, "dateRange": ["...", "..."] },
  "preprocessing": { "input": 3000, "output": 2760, "cancelledRemoved": 240 },
  "rfm": {
    "segmentCount": 8,
    "segments": [ { "name": "Champions", "count": 47, "meanR": 12, "meanF": 9, "meanM": 4200 } ],
    "balance": { "entropy": 0.82, "gini": 0.74 }
  },
  "kmeans": {
    "k": 4, "seed": 42, "iterations": 23,
    "inertia": 1234.5, "silhouette": 0.41,
    "daviesBouldin": 0.88, "calinskiHarabasz": 312.7,
    "clusters": [ { "id": 0, "count": 120, "centroid": [0.2, 1.1, 0.8] } ],
    "balance": { "entropy": 0.79, "gini": 0.71 },
    "stabilityARI": 0.86
  },
  "crossover": [ [ ] ],
  "narratives": [ { "segment": "Champions", "text": "..." } ]
}
```

This artifact directly supports the "evaluation of performance and effectiveness"
objective in the project brief.

---

## 4. Mapping to Project Objectives

| Brief objective | Where satisfied |
|---|---|
| 1. Interactive dashboard for segments + KPIs | Phase 5 (Dashboard) — KPI cards, distribution, heatmap, scatter, table |
| 2. RFM + K-Means segmentation | Phase 4 — `rfmScorer.ts` + `kmeans.ts` (custom TS) |
| 3. Evaluate performance with appropriate metrics | Phase 6 — inertia, silhouette, DB, CH, balance, stability ARI, crossover |
