# Feature Breakdown & Acceptance Criteria

This document expands each development phase into concrete features with
**acceptance criteria** (the "definition of done" per feature).

---

## Phase 1 — Foundation: Auth, Layout, Navigation

### F1.1 Authentication (NextAuth v4, Credentials provider)
- Sign-in page with email + password (shadcn form components).
- Credentials validated against `User` table (bcrypt-hashed passwords).
- Seed a demo user on first run: `admin@segment.local` / `password123`.
- Protected: all dashboard/data routes require session; redirect to `/` sign-in otherwise.
- Sign-out from sidebar avatar menu.
- **AC:** A user can register-or-login, see their name in the sidebar, and sign out. Unauthenticated API calls return 401.

### F1.2 Application Shell
- Left sidebar (collapsible on mobile via shadcn `Sheet`): nav items — Dashboard, Datasets, Segmentation, Evaluation, About.
- Top bar: active dataset name, theme toggle, user avatar.
- Main content area renders the active section.
- **Sticky footer** at the bottom of the viewport (project rule): project name, "Built for academic project", dataset row count.
- Dark mode via `next-themes`.
- **AC:** Footer sticks to bottom on short pages and is pushed down on long pages; layout holds at 375px and 1440px widths.

### F1.3 Responsive & Themed
- Mobile-first; breakpoints sm/md/lg/xl.
- Sidebar collapses to a hamburger sheet under `md`.
- **AC:** No horizontal scroll at 375px; all interactive elements ≥44px touch target.

---

## Phase 2 — Data Layer: Datasets & Upload

### F2.1 Dataset Model
- A `Dataset` represents one logical batch of transactions (uploaded CSV or seeded sample).
- Fields: id, name, source (`upload` | `sample`), rowCount, dateMin, dateMax, createdAt.
- Only **one active dataset** per session (stored in Zustand + persisted on `User` or a session table).
- **AC:** Multiple datasets can coexist; switching the active one updates all downstream views.

### F2.2 CSV Upload
- Drag-and-drop zone + file picker (accept `.csv`).
- Parse with `papaparse` on the client → preview first 10 rows → "Confirm & Import".
- Validate required columns: `InvoiceNo, StockCode, Description, Quantity, InvoiceDate, UnitPrice, CustomerID, Country`.
- On confirm, POST parsed rows to `/api/datasets/upload` → server persists to `Transaction`.
- Show progress + success/error toast.
- **AC:** A valid UCI-shaped CSV uploads and its rows appear in the dataset summary. An invalid CSV (missing columns) is rejected with a clear message.

### F2.3 Sample Dataset Loader
- "Load UCI-style sample" button generates ~3,000 realistic transactions
  (synthetic generator: ~400 customers, 1 year span, skewed monetary, ~8% cancelled tx).
- Generator is deterministic (seeded RNG) so results are reproducible for evaluation.
- **AC:** Clicking the button creates a dataset with ~3k rows and a 1-year date span, including some cancelled transactions.

### F2.4 Datasets Management Page
- Table of datasets: name, source, rows, date range, created, actions (Activate / Delete).
- Active dataset highlighted.
- **AC:** User can activate, delete, and see live row counts.

### F2.5 Transaction Explorer (read-only)
- Paginated table of raw transactions for the active dataset (TanStack Table).
- Filter by CustomerID, InvoiceNo, Country; sort by any column.
- **AC:** 3,000 rows paginate cleanly; filters work.

---

## Phase 3 — Preprocessing Layer

### F3.1 Preprocessing Pipeline (`src/lib/segmentation/preprocess.ts`)
Steps (each a pure function, composable):
1. Drop rows with null/empty `CustomerID`.
2. Drop cancelled transactions (`InvoiceNo` starts with `C`).
3. Drop rows with `Quantity <= 0` or `UnitPrice <= 0`.
4. Parse `InvoiceDate` to ISO.
5. Compute `TotalPrice = Quantity * UnitPrice`.
6. Outlier flag on Monetary (per-customer sum) using IQR (optional toggle; default off to preserve data).
- Returns a cleaned `Transaction[]` + a `PreprocessReport` (rows in/out, dropped reasons).
- **AC:** Running preprocessing on the sample dataset drops the ~8% cancelled tx and reports counts.

### F3.2 RFM Aggregation (`src/lib/segmentation/rfm.ts`)
- Reference date = `max(InvoiceDate) + 1 day`.
- Per customer:
  - `recencyDays = (referenceDate - lastPurchaseDate)` in days.
  - `frequency = count(distinct InvoiceNo)`.
  - `monetary = sum(TotalPrice)`.
- Output: `RfmRow[] = { customerId, recencyDays, frequency, monetary }`.
- Persist to `RfmResult` table linked to the active dataset.
- **AC:** RFM table has one row per customer with sensible positive numbers; recency is 0–365ish for the sample.

### F3.3 Preprocessing UI
- "Run Preprocessing" button on the Segmentation page.
- Shows the `PreprocessReport` (cards: input rows, cleaned rows, cancelled removed, nulls removed).
- RFM preview table (first 20 customers).
- **AC:** Button produces the report + preview within ~2s for the 3k sample.

---

## Phase 4 — Segmentation Engine

### F4.1 RFM Scorer (`src/lib/segmentation/rfmScorer.ts`)
- Quintile bin each dimension (boundaries at 20/40/60/80th percentiles).
- `R` score **inverted** (smaller recency → higher score).
- `F`, `M` score ascending (higher value → higher score).
- 3-digit score string, e.g. `"555"`.
- Named segment mapping (standard RFM taxonomy):
  | Segment | Rule (R,F,M scores) |
  |---|---|
  | Champions | R≥4, F≥4, M≥4 |
  | Loyal | F≥4 (and not Champions) |
  | Potential Loyalist | R≥3, F 2–3 |
  | New Customers | R≥4, F=1 |
  | Promising | R 4–5, F 1–2, M 1–2 (overlap-resolved) |
  | Need Attention | R=3, F=3 |
  | About to Sleep | R=3, F 1–2 |
  | At Risk | R 1–2, F≥4 |
  | Cannot Lose Them | R 1–2, F≥4, M≥4 |
  | Hibernating | R 1–2, F 1–2 |
  | Lost | R=1, F=1, M=1 |
- **AC:** Every customer gets a 3-digit score and exactly one named segment; Champions exist for the sample data.

### F4.2 K-Means Engine (`src/lib/segmentation/kmeans.ts`)
- Input: `RfmRow[]`.
- Transform: `log1p` on each dimension (handles skew), then z-score standardize.
- **k-means++** initialization.
- Iterate: assign (Euclidean) → update (mean) → repeat until assignments stable or `maxIter` (default 100).
- Returns: `{ labels: number[], centroids: number[][], iterations, inertia }`.
- Deterministic given a fixed RNG seed (for reproducible evaluation).
- **AC:** For k=4 on the sample, returns 4 non-empty clusters and an inertia value; converges in <100 iterations.

### F4.3 Optimal-k Diagnostics
- `elbowMethod(rows, kMin=2, kMax=10)` → `{ k, inertia }[]`.
- `silhouetteScores(rows, kMin=2, kMax=10)` → `{ k, silhouette }[]`.
- **AC:** Both arrays have 9 entries; silhouette peaks somewhere in 2..6 for the sample.

### F4.4 Segmentation UI
- Method selector: "RFM Scoring" | "K-Means".
- K-Means controls: k slider (2–10), "Use optimal k (silhouette)" button, "Run" button.
- RFM controls: "Run RFM Scoring" button.
- Results: per-customer labels table + method diagnostics.
- Persist results to `SegmentResult` (method, params, labels JSON, metrics).
- **AC:** User can run both methods, switch between them, and re-run with different k.

---

## Phase 5 — Visualization Dashboard

### F5.1 KPI Cards (top of dashboard)
- Total Customers · Total Revenue · Avg Recency · Avg Frequency · Avg Monetary · # Active Segments.
- Each card: icon, label, big value, small delta vs previous run (if available).
- **AC:** Cards render real numbers from the active dataset's latest segmentation.

### F5.2 Segment Distribution (bar chart)
- Toggle: RFM segments / K-Means clusters.
- Horizontal bars sorted by size; show count + % of base.
- **AC:** Toggling swaps the data; bars are labeled.

### F5.3 RFM Heatmap (segment × dimension)
- Rows = segments; columns = mean R, F, M (normalized 0–1 for color).
- Color scale; tooltip shows raw means + count.
- **AC:** Champions row shows high R/F/M; Lost row shows low.

### F5.4 Cluster Scatter
- X = Recency, Y = Monetary, size = Frequency, color = cluster id.
- Optional log scale toggle for Monetary.
- **AC:** Points are colored by cluster; hovering shows customer + values.

### F5.5 Optimal-k Charts
- Elbow line chart (inertia vs k) + silhouette line chart, with the chosen k marked.
- **AC:** Both charts render 9 points; the silhouette max is annotated.

### F5.6 Customer Table
- TanStack Table: CustomerID, R, F, M, RFM Score, RFM Segment, K-Means Cluster.
- Column filters (segment dropdown, cluster dropdown), global search, sort, paginate (25/50/100).
- "Export CSV" button (client-side blob).
- Row click → drawer with that customer's transaction history.
- **AC:** Filter by "Champions" shows only Champions; export downloads a CSV.

---

## Phase 6 — Evaluation & Comparison

### F6.1 Metrics Panel
- K-Means metrics: **Inertia (WCSS)**, **Silhouette score**, **Davies-Bouldin index**, **Calinski-Harabasz index** (the latter two implemented in TS).
- Segment balance: **entropy** + **Gini** of segment sizes (applies to both methods).
- **AC:** All metrics compute and display for the latest run of each method.

### F6.2 Comparison View
- Side-by-side cards: RFM segments vs K-Means clusters.
- For each method: # segments, balance, top-3 segments by size, mean RFM per segment.
- Crossover matrix: how RFM segments map onto K-Means clusters (which RFM segments dominate each cluster).
- **AC:** Matrix shows meaningful overlap (e.g., a K-Means cluster is mostly Champions + Loyal).

### F6.3 Segment Narrative (rule-based, no LLM)
- For each segment, generate a plain-English description + suggested marketing action using
  **rule-based templates** keyed on the segment's mean RFM profile and named label.
- No external API calls (student does not have a paid LLM API key).
- **AC:** Each segment card shows a description and a suggested action.

### F6.4 Evaluation Report Export
- "Export evaluation report" → JSON (all metrics + segment summaries + crossover matrix).
- **AC:** Downloads a valid, readable JSON file.

---

## Phase 7 — Polish, Testing & Documentation

### F7.1 UX States
- Loading skeletons on every async view.
- Empty states with CTAs ("No dataset — load sample").
- Error states with retry.
- Toasts for all mutations.

### F7.2 About / Methodology Page
- In-app documentation of RFM and K-Means (formulas, steps).
- Useful for the project write-up and the defense.

### F7.3 Self-Verification (Agent Browser)
- Run the prompts in `03-evaluation-testing.md` end-to-end.
- Confirm sticky footer, responsiveness, no console errors.

### F7.4 Code Quality
- `bun run lint` passes.
- Dev log reviewed for runtime errors/hydration warnings.
