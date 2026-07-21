# Customer Segmentation System — Master Planning Document

> A web-based Customer Segmentation System that ingests transactional retail data,
> computes Recency–Frequency–Monetary (RFM) metrics, applies both traditional
> quintile-based RFM scoring and K-Means clustering (implemented natively in TypeScript),
> and presents the results through an interactive analytics dashboard.

---

## 1. Project Overview

### 1.1 Aim
Design and implement an effective **Customer Segmentation System** using data analytics
and machine learning techniques — delivered as a full-stack web application.

### 1.2 Objectives
1. **Interactive dashboard** for visualizing customer segments and key performance indicators (KPIs).
2. **Dual segmentation engine**: traditional RFM scoring **and** K-Means clustering (with elbow method + silhouette coefficient for optimal *k*).
3. **Evaluation** of system performance and effectiveness using appropriate metrics (inertia/WCSS, silhouette score, segment balance, business interpretability).

### 1.3 Why Next.js (and not Python)?
Python (pandas / scikit-learn) is the conventional stack for this kind of analytical workload.
However, for a student project this system is delivered as a **production-style web application**
using Next.js 16. This delivers several pedagogical and practical benefits:

- A single, deployable web app (no separate Jupyter notebook + dashboard split).
- The RFM and K-Means algorithms are **implemented from scratch in TypeScript**,
  which demonstrates real understanding of the algorithms rather than calling a library.
- The end product is a usable, shareable dashboard — closer to a real business tool.

The trade-off (no pandas) is handled by writing a focused data-processing layer in TypeScript
that covers exactly the operations this project needs: parsing, cleaning, aggregation,
quintile binning, normalization, and clustering.

---

## 2. Technology Stack

### 2.1 Pre-installed environment (already configured)
| Concern | Choice |
|---|---|
| Framework | **Next.js 16** (App Router) |
| Language | **TypeScript 5** |
| Database / ORM | **Prisma** + **SQLite** (`db/custom.db`) |
| Auth | **NextAuth.js v4** |
| Server state | **TanStack Query** |
| Client state | **Zustand** |
| Tables | **TanStack Table** |
| Charts | **Recharts** |
| Forms / validation | **react-hook-form** + **zod** |
| Animation | **framer-motion** |
| Toasts | **sonner** |
| Icons | **lucide-react** |

### 2.2 UI Library Decision — HeroUI v2 (migrated)
The student requested **HeroUI v2**. The environment originally shipped with a complete
**shadcn/ui (New York)** component set wired into Tailwind CSS 4, but per the student's
explicit request, we **migrated to HeroUI v2** (`@heroui/react@3.2.2` + `@heroui/theme@2.4.26`).

**Migration notes:**
- HeroUI v2 (v3.x package) uses a **compound component API** based on React Aria Components
  — different from NextUI v2's simple-prop API. E.g. `Card` uses `Card.Header`/`Card.Content`;
  `Modal` uses a `state` prop from `useOverlayState`; `Dropdown` uses `Dropdown.Root`/
  `Trigger`/`Popover`/`Menu`/`Item` with `onAction` on the `Menu`.
- No global `HeroUIProvider` — HeroUI v3 uses `RouterProvider` from `react-aria-components`.
- `tailwind.config.ts` imports the `heroui()` plugin from `@heroui/theme` (not `@heroui/react`).
- `globals.css` uses `@import "tailwindcss"` + `@config "../../tailwind.config.ts"`.
- The `useIsHydrated()` hook replaces the `useState`+`useEffect` mounted pattern
  (avoids the `react-hooks/set-state-in-effect` lint rule).
- The pre-installed shadcn components in `src/components/ui/` are no longer used but kept
  on disk (harmless; can be deleted in a later cleanup).

### 2.3 Additional libraries to install
| Library | Purpose |
|---|---|
| `papaparse` + `@types/papaparse` | Robust CSV parsing for dataset uploads |
| `bcryptjs` + `@types/bcryptjs` | Password hashing for NextAuth credentials |
| `date-fns` | *(already installed)* — date arithmetic for recency |
| `lucide-react` | *(already installed)* — icons |

> **K-Means and RFM are implemented as custom TypeScript modules** — no `ml-kmeans` dependency.
> This keeps the algorithm transparent, auditable, and educational.

### 2.4 z-ai-web-dev-sdk — NOT USED
The environment bundles `z-ai-web-dev-sdk`, but the student does not have a paid API key,
so **no AI/LLM features are used**. Segment narratives and marketing recommendations
(Phase 6) will use **rule-based descriptions** instead of LLM-generated text.

---

## 3. System Architecture (Four Layers)

The architecture follows the layered design described in the project brief, adapted to a
Next.js full-stack implementation.

```
┌─────────────────────────────────────────────────────────────┐
│  4. VISUALIZATION LAYER  (Next.js UI — Recharts + tables)   │
│     KPI cards · segment distribution · RFM heatmap ·        │
│     cluster scatter · customer table · export               │
└───────────────────────────▲─────────────────────────────────┘
                            │ reads segment results
┌───────────────────────────┴─────────────────────────────────┐
│  3. SEGMENTATION ENGINE LAYER  (TypeScript modules)         │
│     • RFM Scorer   (quintile binning → 3-digit score)       │
│     • K-Means      (k-means++ · elbow · silhouette)         │
│     • Segment Labeler (maps scores → named segments)        │
└───────────────────────────▲─────────────────────────────────┘
                            │ reads cleaned customer-level RFM
┌───────────────────────────┴─────────────────────────────────┐
│  2. PREPROCESSING LAYER  (TypeScript modules)               │
│     missing-value handling · cancelled-tx removal ·          │
│     outlier treatment · date parsing · TotalPrice ·          │
│     customer-level aggregation → {R, F, M}                   │
└───────────────────────────▲─────────────────────────────────┘
                            │ reads raw transactions
┌───────────────────────────┴─────────────────────────────────┐
│  1. DATA LAYER  (Prisma/SQLite + CSV upload + seed data)    │
│     UCI Online Retail schema · uploads · sample dataset     │
└─────────────────────────────────────────────────────────────┘
```

Each layer is a set of pure, testable TypeScript functions living under `src/lib/segmentation/`,
exposed through Next.js **API routes** (not server actions, per project convention).

---

## 4. Development Phases

Detailed task lists for each phase live in `01-features.md`, `02-architecture.md`,
and `03-evaluation-testing.md`. This section is the high-level roadmap.

### Phase 0 — Planning & Setup ✅ *(this document)*
- Define scope, stack, architecture, data model, API surface.
- Define evaluation metrics and testing prompts.

### Phase 1 — Foundation: Auth, Layout, Navigation ✅ DONE
- NextAuth credentials provider (users stored in Prisma).
- App shell: sidebar nav, sticky footer, responsive layout, dark mode.
- Seed an admin/demo user.
- Protected routes.
**Deliverable:** A logged-in user sees an empty dashboard shell. *(Verified via Agent Browser)*

### Phase 2 — Data Layer: Datasets & Upload
- Prisma models: `Transaction`, `Dataset`, `CustomerSegmentResult`.
- CSV upload (`papaparse`) → validation → persist to `Transaction`.
- "Load UCI sample" button: seed ~3,000 realistic transactions mirroring UCI schema.
- Datasets management page: list, select active dataset, delete, row-count, date range.
**Deliverable:** User can upload a CSV or load sample data and see a summary.

### Phase 3 — Preprocessing Layer: Cleaning & RFM Aggregation
- `preprocess()` pipeline: drop null CustomerID, drop cancelled (InvoiceNo starting "C"),
  drop non-positive Quantity/UnitPrice, outlier flags (IQR on Monetary), date parsing.
- `computeRFM()` → per-customer `{ recencyDays, frequency, monetary }`.
- Reference date = max InvoiceDate + 1 day.
- Persist RFM rows; expose via API.
**Deliverable:** A "Run Preprocessing" action produces an RFM table preview.

### Phase 4 — Segmentation Engine: RFM Scoring + K-Means
- `rfmScorer()`: quintile bins (R inverted), 3-digit score, named segment mapping
  (Champions, Loyal, At Risk, Hibernating, Lost, etc.).
- `kmeans()`: log-transform + standardize RFM, k-means++ init, iterate assign/update,
  convergence check, configurable max iterations.
- `elbowMethod()`: inertia for k=2..10.
- `silhouetteScore()`: average silhouette for k=2..10.
- Persist both segment labels per customer.
**Deliverable:** User runs both methods and sees per-customer labels + method diagnostics.

### Phase 5 — Visualization Dashboard
- KPI cards: total customers, total revenue, avg recency/frequency/monetary, # segments.
- Segment distribution bar chart (RFM segments + K-Means clusters, toggle).
- RFM heatmap (segment × R/F/M mean).
- Cluster scatter (Recency vs Monetary, colored by cluster).
- Elbow + silhouette line charts.
- Customer table (TanStack Table): filter by segment, sort, paginate, export CSV.
**Deliverable:** A complete, interactive dashboard for both methods.

### Phase 6 — Evaluation & Comparison
- Metrics panel: inertia, silhouette, segment-count, segment-balance (entropy / Gini).
- Side-by-side comparison view: RFM segments vs K-Means clusters.
- Auto-generated segment narrative (optional LLM).
- Exportable evaluation report (CSV/JSON).
**Deliverable:** A user can read which method fits the data better and why.

### Phase 7 — Polish, Testing & Documentation
- Loading/empty/error states across the app.
- Responsive audit (mobile + desktop).
- Sticky-footer audit.
- Agent Browser end-to-end self-verification (per project rules).
- Lint pass + dev-log review.
- In-app "About / Methodology" page documenting algorithms for the write-up.
**Deliverable:** A clean, verified, documented, demo-ready system.

---

## 5. Milestones (indicative)

| Milestone | Phase(s) | Outcome |
|---|---|---|
| M1 — Authenticated shell | 1 | Login, layout, nav |
| M2 — Data ingestible | 2 | Upload + sample data working |
| M3 — RFM computed | 3 | Per-customer RFM table |
| M4 — Both segmentation methods working | 4 | RFM scores + K-Means labels |
| M5 — Dashboard live | 5 | All charts + table |
| M6 — Evaluation reportable | 6 | Metrics + comparison |
| M7 — Verified & documented | 7 | Ready to demo/defend |

---

## 6. Document Index

| File | Contents |
|---|---|
| `README.md` *(this file)* | Overview, stack, architecture, phases, milestones |
| `01-features.md` | Detailed feature breakdown per module + acceptance criteria |
| `02-architecture.md` | Data model (Prisma), API design, module layout, algorithms |
| `03-evaluation-testing.md` | Evaluation metrics, test plan, end-to-end verification prompts |

---

## 7. Key Design Principles

1. **API-first** — all data mutation/analysis goes through `src/app/api/*` routes (no server actions).
2. **Pure, testable engines** — RFM and K-Means are pure TS functions; API routes are thin wrappers.
3. **z-ai-web-dev-sdk only on the server** — never imported in client components.
4. **Responsive + accessible** — semantic HTML, ARIA, keyboard nav, 44px touch targets.
5. **Sticky footer** — `min-h-screen flex flex-col` wrapper, `mt-auto` footer.
6. **No indigo/blue** primary unless requested — use the shadcn neutral/slate theme tokens.
7. **Single visible route** — only `/` is user-facing; everything else is API or nested UI state.
