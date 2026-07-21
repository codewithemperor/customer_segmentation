# Architecture, Data Model & API Design

---

## 1. Module Layout (source tree)

```
src/
├── app/
│   ├── page.tsx                  # Single visible route — hosts the whole app shell
│   ├── layout.tsx                # Root layout (providers, fonts, theme)
│   ├── globals.css
│   └── api/
│       ├── auth/[...nextauth]/route.ts
│       ├── datasets/
│       │   ├── route.ts          # GET list, POST create (sample)
│       │   ├── upload/route.ts   # POST CSV import
│       │   └── [id]/route.ts     # GET one, DELETE
│       ├── transactions/route.ts # GET paginated for active dataset
│       ├── preprocess/route.ts   # POST run preprocessing → RFM
│       ├── rfm/route.ts          # GET RFM table; POST run RFM scoring
│       ├── kmeans/route.ts       # POST run k-means (body: {k}); GET results
│       ├── diagnostics/route.ts  # GET elbow + silhouette for k range
│       ├── metrics/route.ts      # GET evaluation metrics for both methods
│       ├── segments/route.ts     # GET labeled customers (table data)
│       └── export/route.ts       # GET CSV/JSON exports
├── components/
│   ├── ui/                       # shadcn (pre-installed)
│   ├── shell/                    # sidebar, topbar, footer
│   ├── auth/                     # sign-in form
│   ├── datasets/                 # upload, list, explorer
│   ├── segmentation/             # method controls, run panels
│   ├── dashboard/                # KPI cards, charts, heatmap, scatter, table
│   └── evaluation/               # metrics panel, comparison, narrative
├── lib/
│   ├── db.ts                     # Prisma client (exists)
│   ├── auth.ts                   # NextAuth config
│   ├── utils.ts                  # cn() etc. (exists)
│   └── segmentation/
│       ├── types.ts              # RfmRow, SegmentResult, etc.
│       ├── preprocess.ts         # cleaning pipeline
│       ├── rfm.ts                # RFM aggregation
│       ├── rfmScorer.ts          # quintile scoring + segment mapping
│       ├── kmeans.ts             # k-means++ + iteration
│       ├── diagnostics.ts        # elbow, silhouette
│       ├── metrics.ts            # DB index, CH index, entropy, Gini
│       ├── stats.ts              # percentile, mean, std, log1p, zscore
│       └── sampleData.ts         # deterministic UCI-style generator
├── hooks/                        # use-mobile, use-toast (exist) + data hooks
└── stores/                       # zustand: activeDataset, activeMethod
```

---

## 2. Data Model (Prisma / SQLite)

> SQLite primitives only — no arrays/lists. JSON stored as `String` and parsed in code.

```prisma
model User {
  id           String   @id @default(cuid())
  email        String   @unique
  name         String?
  passwordHash String
  role         String   @default("analyst") // analyst | admin
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  datasets     Dataset[]
}

model Dataset {
  id        String   @id @default(cuid())
  name      String
  source    String   // "upload" | "sample"
  ownerId   String
  owner     User     @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  rowCount  Int      @default(0)
  dateMin   DateTime?
  dateMax   DateTime?
  createdAt DateTime @default(now())

  transactions    Transaction[]
  rfmResult       RfmResult?
  segmentResults  SegmentResult[]
}

model Transaction {
  id          String   @id @default(cuid())
  datasetId   String
  dataset     Dataset  @relation(fields: [datasetId], references: [id], onDelete: Cascade)
  invoiceNo   String
  stockCode   String
  description String?
  quantity    Int
  invoiceDate DateTime
  unitPrice   Float
  totalPrice  Float
  customerId  String
  country     String?
  isCancelled Boolean  @default(false)
}

// One per dataset — the customer-level RFM table
model RfmResult {
  id        String   @id @default(cuid())
  datasetId String   @unique
  dataset   Dataset  @relation(fields: [datasetId], references: [id], onDelete: Cascade)
  referenceDate DateTime
  rows      String   // JSON: RfmRow[]
  report    String   // JSON: PreprocessReport
  createdAt DateTime @default(now())
}

// One per (dataset, method) — the latest segmentation output
model SegmentResult {
  id        String   @id @default(cuid())
  datasetId String
  dataset   Dataset  @relation(fields: [datasetId], references: [id], onDelete: Cascade)
  method    String   // "rfm" | "kmeans"
  params    String   // JSON: { k, seed, maxIter, ... } | { }
  labels    String   // JSON: { customerId, label }[]
  metrics   String   // JSON: { inertia?, silhouette?, ... }
  createdAt DateTime @default(now())

  @@unique([datasetId, method])
}
```

---

## 3. API Design

All routes are REST-style under `/api`. Request/response shapes use zod for validation.
All mutating/analytical routes require an authenticated session (return 401 otherwise).

| Method | Route | Purpose | Body / Query | Returns |
|---|---|---|---|---|
| POST | `/api/auth/[...nextauth]` | NextAuth handlers | — | session |
| GET | `/api/datasets` | list current user's datasets | — | `Dataset[]` |
| POST | `/api/datasets` | create sample dataset | `{ name, rows? }` | `Dataset` |
| POST | `/api/datasets/upload` | import CSV | `FormData(csv)` | `Dataset` |
| GET | `/api/datasets/:id` | one dataset | — | `Dataset` |
| DELETE | `/api/datasets/:id` | delete dataset + cascade | — | `{ ok }` |
| GET | `/api/transactions` | paginated raw tx | `?page&size&customerId&country&q` | `{ rows, total }` |
| POST | `/api/preprocess` | run cleaning + RFM | `{ datasetId }` | `RfmResult` |
| GET | `/api/rfm` | get RFM table for active dataset | `?datasetId` | `RfmResult` |
| POST | `/api/rfm/score` | run RFM scoring | `{ datasetId }` | `SegmentResult` |
| POST | `/api/kmeans` | run k-means | `{ datasetId, k, seed? }` | `SegmentResult` |
| GET | `/api/diagnostics` | elbow + silhouette | `?datasetId&kMin=2&kMax=10` | `{ elbow[], silhouette[] }` |
| GET | `/api/metrics` | evaluation metrics | `?datasetId` | `{ rfm, kmeans }` |
| GET | `/api/segments` | labeled customers (table) | `?datasetId&method&page&size&segment&cluster&q` | `{ rows, total }` |
| GET | `/api/export` | export | `?datasetId&method&format=csv|json` | file stream |

**Gateway note:** this app uses only port 3000 (Next.js). No `XTransformPort` needed
unless a mini-service is added later (e.g., a websocket for live progress — not required for MVP).

---

## 4. Algorithm Specifications

### 4.1 Preprocessing
```
input:  Transaction[]
1. filter t where t.customerId != null/empty
2. filter t where !t.invoiceNo.startsWith("C")     // cancelled
3. filter t where t.quantity > 0 && t.unitPrice > 0
4. t.totalPrice = t.quantity * t.unitPrice
5. (optional) flag monetary outliers via IQR on per-customer sum
output: cleaned Transaction[] + PreprocessReport{ input, output, droppedCancelled, droppedNulls, droppedNonPositive }
```

### 4.2 RFM Aggregation
```
referenceDate = max(invoiceDate) + 1 day
for each customer c:
  recencyDays = floor((referenceDate - max(c.invoiceDate)) / 1 day)
  frequency   = count(distinct c.invoiceNo)
  monetary    = sum(c.totalPrice)
```

### 4.3 RFM Quintile Scoring
```
For R: sort asc by recencyDays; bin into 5 by percentiles (20/40/60/80).
       smallest recency → score 5; largest → score 1.
For F, M: sort asc; bin into 5. largest → score 5.
score3 = "" + rScore + fScore + mScore
map to named segment via the rule table (see 01-features.md F4.1).
```

### 4.4 K-Means (custom TS)
```
prep:
  X[i] = [ log1p(R), log1p(F), log1p(M) ]          // handle skew
  X[i] = (X[i] - mean) / std                        // standardize
init (k-means++):
  c1 = random point
  cj = point chosen with prob ∝ minDist(x, centroids)²
iterate (≤ maxIter):
  assign each x to nearest centroid (Euclidean)
  recompute centroids = mean of assigned points
  stop if no assignment changed
inertia = Σ dist(x, centroid(x))²
```

### 4.5 Optimal-k Diagnostics
- **Elbow**: inertia for k = 2..10; "elbow" = max curvature (second derivative).
- **Silhouette**: for each point, `s = (b-a)/max(a,b)` where `a`=mean intra-cluster dist, `b`=mean nearest-cluster dist; average over all points. Optimal k = argmax.

### 4.6 Evaluation Metrics
- **Inertia (WCSS)** — K-Means only.
- **Silhouette** — K-Means only.
- **Davies-Bouldin** — `mean over i of max_{j≠i} ( (σ_i + σ_j) / d(c_i,c_j) )` — lower is better.
- **Calinski-Harabasz** — `[ Σ n_i·||c_i − c||² / (k−1) ] / [ Σ Σ ||x − c_i||² / (N−k) ]` — higher is better.
- **Segment balance** — entropy `H = −Σ p_i·log p_i` (normalized by log k) and Gini; applies to both methods.

---

## 5. State Management

| State | Tool | Scope |
|---|---|---|
| Auth session | NextAuth | server + client (`useSession`) |
| Server data | TanStack Query | datasets, rfm, segments, metrics, diagnostics |
| Active dataset id | Zustand (persisted to localStorage) | global client |
| Active method (rfm/kmeans) | Zustand | dashboard |
| K-Means params (k, seed) | Zustand | segmentation page |
| Toasts | sonner | global |

---

## 6. Performance & Limits

- Sample dataset ~3,000 rows → preprocessing + RFM < 200ms; K-Means (k=4, maxIter=100) < 500ms.
- Uploaded datasets capped at ~50,000 rows for the sandbox (warn above that).
- All heavy work runs in the API route (server), never in the client.
- K-Means is O(N·k·iter·d) — fine for these sizes.
- Diagnostics (elbow+silhouette over 9 k-values) is the heaviest call (~9× k-means + 9× silhouette); cache per dataset in `RfmResult`-adjacent storage or recompute on demand with a loading state.

---

## 7. Security Notes

- Passwords hashed with `bcrypt`.
- All API routes check `getServerSession` → 401 if absent.
- Dataset ownership enforced: a user can only read/modify their own datasets.
- CSV upload size-limited; parsed server-side after a schema check.
- `z-ai-web-dev-sdk` used only in server routes (LLM narrative feature).
