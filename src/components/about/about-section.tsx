// About / Methodology page — Phase 7, F7.2.
//
// Static, self-contained documentation of the project's algorithms, formulas,
// data model, and architecture. Built for the project write-up and the oral
// defense: every formula and rule stated here comes directly from the
// implementation in src/lib/segmentation/*.ts.
//
// No "use client" needed — this is purely presentational content rendered
// inside the client-side SectionView tree (which already declares "use
// client"). No hooks, no state, no fetches.
//
// HeroUI v2 Card compound pattern: Card.Header / Card.Title /
// Card.Description / Card.Content (NOT CardHeader/CardContent).

import { Card } from "@heroui/react";
import {
  Info,
  Layers,
  Database,
  Filter,
  Sigma,
  Target,
  LineChart,
  Gauge,
  Clock,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

// ---------------------------------------------------------------------------
// Segment color palette (mirror of segment-helpers.ts SEGMENT_COLORS).
// Inlined here so this documentation card is fully self-contained —
// importing from segment-helpers would pull a "use client" module into a
// server-renderable file for no functional benefit (we only use the colors
// as documentation aids).
// ---------------------------------------------------------------------------
const SEGMENT_COLORS: Record<string, string> = {
  Champions: "#0d9488", // teal-600
  Loyal: "#0f766e", // teal-700
  "Potential Loyalist": "#0891b2", // cyan-600
  "New Customers": "#65a30d", // lime-600
  Promising: "#84cc16", // lime-500
  "Need Attention": "#ca8a04", // yellow-600
  "About to Sleep": "#d97706", // amber-600
  "At Risk": "#ea580c", // orange-600
  "Cannot Lose Them": "#dc2626", // red-600
  Hibernating: "#9f1239", // rose-800
  Lost: "#7f1d1d", // red-900
};

// ---------------------------------------------------------------------------
// 11-segment taxonomy — verbatim from src/lib/segmentation/rfmScorer.ts
// (SEGMENT_RULES + SEGMENT_DESCRIPTIONS + SEGMENT_ORDER).
// Rules are listed in their canonical display order (best → worst), NOT the
// internal evaluation order (priority — first match wins — which is captured
// in the prose note below the table).
// ---------------------------------------------------------------------------
interface SegmentRow {
  name: string;
  rule: string;
  description: string;
}

const SEGMENT_TABLE: SegmentRow[] = [
  {
    name: "Champions",
    rule: "R ≥ 4, F ≥ 4, M ≥ 4",
    description: "Bought recently, buy often, and spend the most. Your best customers.",
  },
  {
    name: "Loyal",
    rule: "F ≥ 4 (R ≥ 3 implied)",
    description: "Consistent repeat buyers — the backbone of your revenue.",
  },
  {
    name: "Potential Loyalist",
    rule: "R ≥ 3, F ∈ {2, 3}",
    description: "Recent, with some repeat activity — nurture into Loyal.",
  },
  {
    name: "New Customers",
    rule: "R ≥ 4, F = 1",
    description: "First purchase was recent; relationship just beginning.",
  },
  {
    name: "Promising",
    rule: "R ≥ 4, F ≤ 2, M ≤ 2",
    description: "Recent shoppers with low spend — potential to grow.",
  },
  {
    name: "Need Attention",
    rule: "R = 3, F = 3",
    description: "Average on all fronts — a nudge could push them either way.",
  },
  {
    name: "About to Sleep",
    rule: "R = 3, F ≤ 2",
    description: "Below-average recency and frequency; may go dormant.",
  },
  {
    name: "At Risk",
    rule: "R ∈ {1, 2}, F ≥ 3 (extended)",
    description: "Purchased decently in the past but haven't bought recently.",
  },
  {
    name: "Cannot Lose Them",
    rule: "R ≤ 2, F ≥ 4, M ≥ 4",
    description: "Made big purchases and visited often, but haven't returned lately.",
  },
  {
    name: "Hibernating",
    rule: "R ≤ 2, F ≤ 2",
    description: "Low recency and frequency; mostly inactive.",
  },
  {
    name: "Lost",
    rule: "R = 1, F = 1, M = 1",
    description: "Lowest scores across the board; effectively churned.",
  },
];

// ---------------------------------------------------------------------------
// Evaluation metrics table — verbatim formulas from src/lib/segmentation/metrics.ts.
// ---------------------------------------------------------------------------
interface MetricRow {
  name: string;
  formula: string;
  direction: string;
  appliesTo: string;
}

const METRIC_TABLE: MetricRow[] = [
  {
    name: "Inertia / WCSS",
    formula: "Σᵢ ‖xᵢ − c(labelᵢ)‖²",
    direction: "↓ lower = tighter clusters",
    appliesTo: "K-Means",
  },
  {
    name: "Silhouette",
    formula: "mean of (bᵢ − aᵢ) / max(aᵢ, bᵢ)",
    direction: "↑ higher (−1..1)",
    appliesTo: "K-Means",
  },
  {
    name: "Davies-Bouldin",
    formula: "mean over i of max_{j≠i} ( (σᵢ + σⱼ) / d(cᵢ, cⱼ) )",
    direction: "↓ lower = better",
    appliesTo: "K-Means",
  },
  {
    name: "Calinski-Harabasz",
    formula: "[ Σᵢ nᵢ·‖cᵢ − c‖² / (k−1) ] / [ Σᵢ Σ‖x − cᵢ‖² / (N−k) ]",
    direction: "↑ higher = better",
    appliesTo: "K-Means",
  },
  {
    name: "Entropy (H)",
    formula: "H = −Σ pᵢ · ln(pᵢ)  (nats)",
    direction: "— (raw, normalize for comparison)",
    appliesTo: "Both",
  },
  {
    name: "Normalized Entropy",
    formula: "H / ln(k)  →  0..1",
    direction: "↑ higher (1 = balanced)",
    appliesTo: "Both",
  },
  {
    name: "Gini",
    formula: "G = (Σᵢ (2i − n − 1) · xᵢ) / (n · Σxᵢ)",
    direction: "↓ lower (0 = balanced)",
    appliesTo: "Both",
  },
];

// ---------------------------------------------------------------------------
// System performance targets — from planning/03-evaluation-testing.md §1.6.
// ---------------------------------------------------------------------------
interface TargetRow {
  operation: string;
  target: string;
}

const PERFORMANCE_TABLE: TargetRow[] = [
  { operation: "Preprocessing (3k rows)", target: "< 300 ms" },
  { operation: "RFM aggregation (3k rows)", target: "< 200 ms" },
  { operation: "K-Means k=4, 3k rows", target: "< 800 ms" },
  { operation: "Full diagnostics (elbow + silhouette, k=2..10)", target: "< 5 s" },
  { operation: "Dashboard initial load (cached results)", target: "< 1.5 s" },
  { operation: "Lint (bun run lint)", target: "0 errors" },
];

// ---------------------------------------------------------------------------
// Small inline-code pill — consistent styling for formulas / identifiers.
// ---------------------------------------------------------------------------
function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-default-100 px-1.5 py-0.5 text-xs font-mono text-default-800">
      {children}
    </code>
  );
}

// ---------------------------------------------------------------------------
// Section header sub-component — icon square + title + description, matching
// the project's other section headers (dashboard, evaluation).
// ---------------------------------------------------------------------------
function SectionHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Card.Header className="flex flex-col items-start gap-1 px-6 pt-6">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <Card.Title className="text-lg font-semibold">{title}</Card.Title>
      </div>
      <Card.Description className="text-sm text-default-500">
        {description}
      </Card.Description>
    </Card.Header>
  );
}

// ---------------------------------------------------------------------------
// Small helper: colored dot for a segment name.
// ---------------------------------------------------------------------------
function SegmentDot({ segment }: { segment: string }) {
  const color = SEGMENT_COLORS[segment] ?? "#64748b";
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

// ===========================================================================
// Main component
// ===========================================================================
export function AboutSection() {
  return (
    <div className="space-y-6">
      {/* ── Page header ─────────────────────────────────────────────────── */}
      <header className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Info className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            About &amp; Methodology
          </h1>
          <p className="text-sm text-default-500">
            Algorithms, formulas, data model, and architecture — a self-contained
            reference for the project write-up and oral defense.
          </p>
        </div>
      </header>

      {/* ── Card 1 — Project Overview ───────────────────────────────────── */}
      <Card>
        <SectionHeader
          icon={Info}
          title="Project Overview"
          description="Aim, objectives, technology choices, and the four-layer architecture."
        />
        <Card.Content className="space-y-5 px-6 pb-6 pt-2 text-sm text-default-700">
          <section>
            <h3 className="mb-1 font-medium text-default-900">Aim</h3>
            <p className="text-default-600">
              Design and implement an effective Customer Segmentation System using
              data analytics and machine learning techniques, delivered as a
              full-stack web application.
            </p>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Objectives</h3>
            <ol className="list-decimal space-y-1 pl-5 text-default-600">
              <li>
                Build an interactive dashboard for visualizing customer segments
                and key performance indicators (KPIs).
              </li>
              <li>
                Implement and compare two segmentation techniques: RFM quintile
                scoring and K-Means clustering.
              </li>
              <li>
                Evaluate performance with appropriate intrinsic and business
                metrics (inertia, silhouette, Davies-Bouldin, Calinski-Harabasz,
                entropy, Gini, crossover matrix).
              </li>
            </ol>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Technology stack</h3>
            <p className="text-default-600">
              Next.js 16 · TypeScript · Prisma + SQLite · NextAuth v4 · HeroUI v2 ·
              Recharts · TanStack Query / Table · Zustand · Tailwind CSS 4.
            </p>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Architecture</h3>
            <p className="mb-2 text-default-600">
              The system is organized into four cooperating layers, each a pure
              TypeScript module that can be reasoned about and tested in isolation:
            </p>
            <ol className="list-decimal space-y-1 pl-5 text-default-600">
              <li>
                <span className="font-medium text-default-800">Data ingestion</span>{" "}
                — CSV upload (papaparse) or seeded UCI-style sample loader; rows
                persist to <Code>Transaction</Code>.
              </li>
              <li>
                <span className="font-medium text-default-800">Preprocessing</span>{" "}
                — nulls / cancelled / non-positive filtering, derived{" "}
                <Code>totalPrice</Code>, optional IQR outlier flag.
              </li>
              <li>
                <span className="font-medium text-default-800">Segmentation engine</span>{" "}
                — RFM aggregation, RFM quintile scorer, and K-Means++ clusterer.
              </li>
              <li>
                <span className="font-medium text-default-800">Visualization &amp; evaluation</span>{" "}
                — dashboard, evaluation metrics, comparison view, narrative cards.
              </li>
            </ol>
            <p className="mt-2 text-default-600">
              RFM and K-Means are <span className="font-medium">implemented from
              scratch in pure TypeScript</span> — no Python, no{" "}
              <Code>ml-kmeans</Code>, no external ML runtime — for transparency and
              educational value. Every formula on this page is the literal code in{" "}
              <Code>src/lib/segmentation/</Code>.
            </p>
          </section>
        </Card.Content>
      </Card>

      {/* ── Card 2 — Data Model & Pipeline ──────────────────────────────── */}
      <Card>
        <SectionHeader
          icon={Database}
          title="Data Model & Pipeline"
          description="How a row travels from CSV upload to a labeled customer on the dashboard."
        />
        <Card.Content className="space-y-5 px-6 pb-6 pt-2 text-sm text-default-700">
          <section>
            <h3 className="mb-1 font-medium text-default-900">End-to-end flow</h3>
            <div className="rounded-lg border border-default-200 bg-default-50 p-3">
              <p className="font-mono text-xs leading-relaxed text-default-700">
                CSV upload / sample loader
                <span className="mx-2 text-default-400">→</span> Transaction table
                <span className="mx-2 text-default-400">→</span> Preprocessing pipeline
                <span className="mx-2 text-default-400">→</span> RFM aggregation (per customer)
                <span className="mx-2 text-default-400">→</span> Segmentation (RFM scoring | K-Means++)
                <span className="mx-2 text-default-400">→</span> Visualization (Dashboard)
                <span className="mx-2 text-default-400">→</span> Evaluation (metrics, crossover, narratives)
              </p>
            </div>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Prisma models</h3>
            <p className="mb-2 text-default-600">
              SQLite is used through Prisma. JSON-valued fields (RFM rows, segment
              labels, metrics) are stored as <Code>String</Code> and parsed in
              code — SQLite has no native array/list type.
            </p>
            <ul className="list-disc space-y-1 pl-5 text-default-600">
              <li>
                <Code>User</Code> — NextAuth account, bcrypt-hashed password, owns
                datasets.
              </li>
              <li>
                <Code>Dataset</Code> — one logical batch of transactions (uploaded
                CSV or sample). Has <Code>rowCount</Code>, <Code>dateMin</Code>,{" "}
                <Code>dateMax</Code>.
              </li>
              <li>
                <Code>Transaction</Code> — line item: <Code>InvoiceNo</Code>,{" "}
                <Code>StockCode</Code>, <Code>Description</Code>, <Code>Quantity</Code>,{" "}
                <Code>InvoiceDate</Code>, <Code>UnitPrice</Code>, <Code>TotalPrice</Code>,{" "}
                <Code>CustomerID</Code>, <Code>Country</Code>, <Code>isCancelled</Code>.
              </li>
              <li>
                <Code>RfmResult</Code> — one per dataset. Holds the reference date,
                the per-customer RFM rows JSON, and the preprocessing report JSON.
              </li>
              <li>
                <Code>SegmentResult</Code> — one per (dataset, method). Holds the
                method, params (<Code>k</Code>, <Code>seed</Code>, <Code>maxIter</Code>),
                per-customer labels JSON, and metrics JSON.{" "}
                <Code>@@unique([datasetId, method])</Code> so the latest run replaces
                the previous one.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Sample dataset</h3>
            <p className="text-default-600">
              The built-in sample loader (<Code>src/lib/sample-data.ts</Code>)
              generates a UCI Online Retail-style synthetic dataset deterministically
              via a seeded <Code>mulberry32</Code> PRNG: roughly 3,000 line items
              across ~400 customers over a one-year span, with ~8% cancelled
              transactions and a skewed monetary distribution. The same seed always
              produces the same dataset, so evaluation results are reproducible
              for the write-up.
            </p>
          </section>
        </Card.Content>
      </Card>

      {/* ── Card 3 — Preprocessing Pipeline ─────────────────────────────── */}
      <Card>
        <SectionHeader
          icon={Filter}
          title="Preprocessing Pipeline"
          description="Five composable pure functions that turn raw transactions into a clean RFM-ready table."
        />
        <Card.Content className="space-y-5 px-6 pb-6 pt-2 text-sm text-default-700">
          <p className="text-default-600">
            Implemented in <Code>src/lib/segmentation/preprocess.ts</Code> as a
            single pass over the raw rows. Each step is a small filter or transform;
            they are applied in strict order so the <Code>PreprocessReport</Code>{" "}
            can attribute every dropped row to exactly one reason.
          </p>

          <section>
            <h3 className="mb-2 font-medium text-default-900">Pipeline steps (in order)</h3>
            <ol className="list-decimal space-y-3 pl-5 text-default-600">
              <li>
                <span className="font-medium text-default-800">
                  Drop rows with missing CustomerID.
                </span>{" "}
                Rows whose <Code>customerId</Code> is null, empty, or whitespace
                are removed (<Code>droppedNulls</Code>).
                <span className="mt-1 block text-xs text-default-500">
                  Why: a row without a customer cannot be aggregated to the
                  customer level — RFM needs a per-customer grouping key.
                </span>
              </li>
              <li>
                <span className="font-medium text-default-800">
                  Drop cancelled orders.
                </span>{" "}
                Any row whose <Code>InvoiceNo</Code> starts with{" "}
                <Code>&quot;C&quot;</Code> (or has <Code>isCancelled = true</Code>)
                is removed (<Code>droppedCancelled</Code>).
                <span className="mt-1 block text-xs text-default-500">
                  Why: a cancelled order carries a negative <Code>Quantity</Code>,
                  which would produce a negative <Code>monetary</Code> and corrupt
                  both the RFM quintiles and the K-Means feature transform.
                </span>
              </li>
              <li>
                <span className="font-medium text-default-800">
                  Drop non-positive Quantity or UnitPrice.
                </span>{" "}
                Rows with <Code>Quantity ≤ 0</Code> or <Code>UnitPrice ≤ 0</Code>{" "}
                (or non-finite values) are removed (<Code>droppedNonPositive</Code>).
                <span className="mt-1 block text-xs text-default-500">
                  Why: pricing / data-entry errors would create zero or negative
                  revenue, again breaking the monetary distribution.
                </span>
              </li>
              <li>
                <span className="font-medium text-default-800">
                  Normalize: compute <Code>totalPrice = Quantity × UnitPrice</Code>.
                </span>{" "}
                The <Code>invoiceDate</Code> is also normalized to ISO 8601 (a
                no-op when coming from Prisma, kept for safety against ad-hoc CSV
                uploads).
                <span className="mt-1 block text-xs text-default-500">
                  Why: <Code>totalPrice</Code> is the per-line revenue used by the
                  RFM aggregator to sum each customer&apos;s monetary value.
                </span>
              </li>
              <li>
                <span className="font-medium text-default-800">
                  Optional IQR outlier flag on monetary value.
                </span>{" "}
                When <Code>flagOutliers = true</Code>, the pipeline computes each
                customer&apos;s summed monetary, then flags customers whose total
                exceeds <Code>Q3 + 1.5 × IQR</Code>. These customers are{" "}
                <span className="font-medium">flagged, not removed</span> — the
                <Code> outlierCustomerIds</Code> list is returned in the report
                but every customer stays in the RFM table.
                <span className="mt-1 block text-xs text-default-500">
                  Why: high-spend customers are usually your best customers, not
                  noise. Flagging them lets the analyst inspect them without
                  distorting the segmentation by silently dropping them.
                </span>
              </li>
            </ol>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Reference date for RFM</h3>
            <p className="text-default-600">
              The RFM reference date is <Code>max(invoiceDate) + 1 day</Code> —
              the day after the most recent transaction in the cleaned dataset.
              Using a within-data reference (rather than <Code>today()</Code>)
              keeps recency values comparable across re-runs and lets the sample
              dataset behave identically no matter when the project is graded.
            </p>
          </section>
        </Card.Content>
      </Card>

      {/* ── Card 4 — RFM Analysis (the big one) ─────────────────────────── */}
      <Card>
        <SectionHeader
          icon={Sigma}
          title="RFM Analysis"
          description="Recency / Frequency / Monetary aggregation, quintile scoring, and the 11-segment taxonomy."
        />
        <Card.Content className="space-y-6 px-6 pb-6 pt-2 text-sm text-default-700">
          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Step 1 — R, F, M definitions
            </h3>
            <p className="mb-2 text-default-600">
              For each customer (after preprocessing), three scalar features are
              computed from their cleaned transaction history:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-default-600">
              <li>
                <span className="font-medium text-default-800">Recency (R):</span>{" "}
                number of days between the reference date and the customer&apos;s
                most recent purchase. <span className="italic">Smaller is better</span>{" "}
                — a customer who bought yesterday has R near 0.
              </li>
              <li>
                <span className="font-medium text-default-800">Frequency (F):</span>{" "}
                count of <span className="italic">distinct</span> invoice numbers
                (i.e. distinct orders, not line items). Higher is better.
              </li>
              <li>
                <span className="font-medium text-default-800">Monetary (M):</span>{" "}
                sum of <Code>totalPrice</Code> across all the customer&apos;s
                transactions. Higher is better.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Step 2 — Quintile scoring (1–5 per dimension)
            </h3>
            <p className="mb-2 text-default-600">
              Each dimension is binned into five buckets using the 20th, 40th,
              60th, and 80th percentiles (linear-interpolation percentile,
              NumPy-compatible). The result is a 3-digit score string like{" "}
              <Code>&quot;555&quot;</Code>.
            </p>
            <div className="space-y-2 rounded-lg border border-default-200 bg-default-50 p-3">
              <p className="font-mono text-xs text-default-800">
                score_R = quintile(recencyDays, [p20, p40, p60, p80], invert = true)
              </p>
              <p className="font-mono text-xs text-default-800">
                score_F = quintile(frequency, [p20, p40, p60, p80], invert = false)
              </p>
              <p className="font-mono text-xs text-default-800">
                score_M = quintile(monetary, [p20, p40, p60, p80], invert = false)
              </p>
              <p className="font-mono text-xs text-default-800">
                score3 = &quot;{`{R}{F}{M}`}&quot;  // e.g. &quot;555&quot;
              </p>
            </div>
            <p className="mt-2 text-default-600">
              <span className="font-medium text-default-800">Direction:</span>{" "}
              R is <span className="italic">inverted</span> — the smallest recency
              (most recent purchase) maps to score 5, the largest (most lapsed)
              maps to score 1. F and M are ascending — the largest value maps to 5.
              This way a high 3-digit score always means a high-value customer.
            </p>
            <p className="mt-1 text-default-600">
              <span className="font-medium text-default-800">Binning rule</span>{" "}
              (from <Code>rfmScorer.ts</Code>):{" "}
              <Code>value ≤ p20 → bin 0</Code>, <Code>≤ p40 → bin 1</Code>, ...,{" "}
              <Code>&gt; p80 → bin 4</Code>; the final score is{" "}
              <Code>bin + 1</Code> (ascending) or <Code>5 − bin</Code> (inverted).
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Step 3 — The 11-segment taxonomy
            </h3>
            <p className="mb-2 text-default-600">
              The 3-digit score is mapped to a named segment via a priority-ordered
              rule table. Rules are evaluated in order; the <span className="italic">
              first match wins</span>, which guarantees every (R, F, M) triple in
              <Code>{` {1..5}³ `}</Code> maps to exactly one segment.
            </p>

            <div className="overflow-x-auto rounded-lg border border-default-200">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="bg-default-100 text-left text-xs uppercase tracking-wide text-default-600">
                    <th className="px-3 py-2 font-semibold">Segment</th>
                    <th className="px-3 py-2 font-semibold">Rule (R, F, M scores)</th>
                    <th className="px-3 py-2 font-semibold">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-default-200">
                  {SEGMENT_TABLE.map((row) => (
                    <tr key={row.name} className="align-top hover:bg-default-50">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <SegmentDot segment={row.name} />
                          <span className="font-medium text-default-900">
                            {row.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <code className="font-mono text-xs text-default-700">
                          {row.rule}
                        </code>
                      </td>
                      <td className="px-3 py-2 text-default-600">
                        {row.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-default-600">
              <span className="font-medium text-default-900">Rule priority.</span>{" "}
              Although the table above is sorted in display order (best → worst),
              the implementation evaluates rules in a different internal order to
              ensure every triple matches exactly one segment:
            </p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs text-default-600">
              <li>
                <span className="font-medium">Champions</span> — most specific
                (high on all three), checked first.
              </li>
              <li>
                <span className="font-medium">Cannot Lose Them</span> — high-value
                but lapsed; a subset of At Risk, so checked before it.
              </li>
              <li>
                <span className="font-medium">At Risk</span> — broad low-recency
                rule.
              </li>
              <li>
                <span className="font-medium">Loyal</span> — frequent, not lapsed,
                not champion.
              </li>
              <li>
                Mid-tier segments (New Customers, Promising, Need Attention, About
                to Sleep, Potential Loyalist) — ordered most-specific to least.
              </li>
              <li>
                <span className="font-medium">Lost</span> — most specific of the
                low end.
              </li>
              <li>
                <span className="font-medium">Hibernating</span> — catch-all for
                low R + low F.
              </li>
            </ol>

            <p className="mt-3 text-default-600">
              <span className="font-medium text-default-900">
                &quot;At Risk&quot; extension.
              </span>{" "}
              The classic RFM table says <Code>R ∈ {`{1, 2}`}, F ≥ 4</Code> for At
              Risk, which leaves a gap for <Code>R ∈ {`{1, 2}`}, F = 3</Code> (no
              rule would match). We extend At Risk to <Code>F ≥ 3</Code> — a
              defensible interpretation: low-recency, mid-frequency customers are
              indeed at risk of churning. The <Code>(R, F, M)</Code> triple is
              otherwise fully covered.
            </p>
          </section>
        </Card.Content>
      </Card>

      {/* ── Card 5 — K-Means Clustering ─────────────────────────────────── */}
      <Card>
        <SectionHeader
          icon={Target}
          title="K-Means Clustering"
          description="Feature engineering, k-means++ initialization, Lloyd's iterations, convergence, and determinism."
        />
        <Card.Content className="space-y-6 px-6 pb-6 pt-2 text-sm text-default-700">
          <p className="text-default-600">
            Implemented in <Code>src/lib/segmentation/kmeans.ts</Code> — pure
            TypeScript, no ML libraries. Defaults:{" "}
            <Code>k = 4</Code>, <Code>seed = 42</Code>, <Code>maxIter = 100</Code>.
          </p>

          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Step 1 — Feature engineering
            </h3>
            <p className="mb-2 text-default-600">
              The 3 RFM features are preprocessed before clustering:
            </p>
            <div className="space-y-1 rounded-lg border border-default-200 bg-default-50 p-3">
              <p className="font-mono text-xs text-default-800">
                x_R = z(log1p(R))   = (log1p(recencyDays) − μ_R) / σ_R
              </p>
              <p className="font-mono text-xs text-default-800">
                x_F = z(log1p(F))   = (log1p(frequency) − μ_F) / σ_F
              </p>
              <p className="font-mono text-xs text-default-800">
                x_M = z(log1p(M))   = (log1p(monetary) − μ_M) / σ_M
              </p>
              <p className="font-mono text-xs text-default-800">
                X[i] = [x_R, x_F, x_M]
              </p>
            </div>
            <p className="mt-2 text-default-600">
              <span className="font-medium text-default-800">Why log1p?</span>{" "}
              Monetary and frequency are heavily right-skewed (a handful of
              customers spend orders of magnitude more than the median). The{" "}
              <Code>log(1 + x)</Code> transform compresses the long tail so a
              single whale customer doesn&apos;t dominate the Euclidean distance.
              <Code> log1p</Code> (rather than <Code>log</Code>) is used so a
              zero value is well-defined (returns 0, not −∞).
            </p>
            <p className="mt-1 text-default-600">
              <span className="font-medium text-default-800">Why z-score?</span>{" "}
              K-Means is scale-sensitive — it minimizes Euclidean distance, so a
              dimension with larger numeric range would dominate the cluster
              assignment. Standardizing each column to mean 0 / std 1 puts all
              three features on an equal footing.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Step 2 — k-means++ initialization
            </h3>
            <p className="mb-2 text-default-600">
              Pure random initialization often picks centroids that cluster
              together, leading to slow convergence and poor local minima.
              k-means++ spreads the initial centroids apart:
            </p>
            <ol className="list-decimal space-y-2 pl-5 text-default-600">
              <li>
                Pick the <span className="font-medium">first centroid</span>{" "}
                uniformly at random from the <Code>N</Code> data points.
              </li>
              <li>
                For each remaining point <Code>x</Code>, compute{" "}
                <Code>D(x)²</Code> — the squared Euclidean distance from{" "}
                <Code>x</Code> to its <span className="italic">nearest</span>{" "}
                existing centroid.
              </li>
              <li>
                Sample the <span className="font-medium">next centroid</span> from
                the data points with probability proportional to{" "}
                <Code>D(x)²</Code>. Points far from all existing centroids are
                more likely to be chosen.
              </li>
              <li>
                Repeat until <Code>k</Code> centroids have been selected.
              </li>
            </ol>
            <p className="mt-2 text-default-600">
              In code (<Code>kmeansPlusPlus</Code>), the sampling is done by
              computing a cumulative sum of <Code>D(x)²</Code> and walking until
              a uniform random draw in <Code>[0, total)</Code> is reached —
              equivalent to the categorical distribution above. If all points are
              identical to existing centroids (<Code>total = 0</Code>), a random
              point is picked as a fallback.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Step 3 — Lloyd&apos;s iterations
            </h3>
            <p className="mb-2 text-default-600">
              Each iteration has two phases:
            </p>
            <ol className="list-decimal space-y-2 pl-5 text-default-600">
              <li>
                <span className="font-medium text-default-800">Assignment step.</span>{" "}
                Each point <Code>xᵢ</Code> is assigned to the nearest centroid
                (Euclidean distance in the standardized feature space). For
                speed, the implementation uses squared distance in the inner
                loop — the <Code>sqrt</Code> is monotonic and the argmin is
                unchanged.
              </li>
              <li>
                <span className="font-medium text-default-800">Update step.</span>{" "}
                Each centroid is recomputed as the mean of its assigned points.
                If a cluster becomes empty, its centroid is reinitialized to the
                point farthest from its own centroid — a standard repair that
                avoids degenerate empty clusters.
              </li>
            </ol>
          </section>

          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Step 4 — Convergence
            </h3>
            <p className="text-default-600">
              Iteration stops when either (a) <span className="font-medium">
              no assignment changes</span> between consecutive iterations (the
              labels have stabilized), or (b) <Code>maxIter = 100</Code> is
              reached. The implementation checks for label stability before the
              update step, so a converged run reports{" "}
              <Code>iterations</Code> equal to the number of assignment passes
              actually performed (typically &lt; 20 for the sample dataset).
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Step 5 — Determinism (reproducible results)
            </h3>
            <p className="text-default-600">
              The PRNG is a seeded <Code>mulberry32</Code> generator. Given the
              same <Code>seed</Code> (default <Code>42</Code>) and the same RFM
              table, the clusterer produces identical centroids and labels run
              after run — essential for reproducible evaluation numbers in the
              write-up. The Segmentation UI exposes a seed field so the analyst
              can deliberately perturb initialization and observe stability.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-medium text-default-900">
              Centroids vs. cluster profiles
            </h3>
            <p className="text-default-600">
              Centroids live in the <span className="italic">standardized
              log-space</span> described in Step 1 — three-dimensional vectors
              whose coordinates are z-scores, hard to interpret directly. For
              the dashboard, the K-Means view back-transforms cluster profiles
              to real R / F / M means by averaging the original (un-standardized,
              un-logged) RFM values of each cluster&apos;s members. So the UI
              reads &quot;Cluster 1: mean R = 19.7d, F = 9.2, M = £1,904&quot;
              even though the underlying centroid coordinates are z-scores.
            </p>
          </section>
        </Card.Content>
      </Card>

      {/* ── Card 6 — Optimal-k Selection ────────────────────────────────── */}
      <Card>
        <SectionHeader
          icon={LineChart}
          title="Optimal-k Selection"
          description="How the system recommends a cluster count via the elbow and silhouette methods."
        />
        <Card.Content className="space-y-5 px-6 pb-6 pt-2 text-sm text-default-700">
          <p className="text-default-600">
            Implemented in <Code>src/lib/segmentation/diagnostics.ts</Code> and
            surfaced on the Segmentation page. The system runs K-Means for{" "}
            <Code>k = 2..10</Code> and recommends the silhouette-argmax{" "}
            <Code>k</Code> via a &quot;Use optimal k&quot; button.
          </p>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Elbow method</h3>
            <p className="text-default-600">
              Plot <span className="font-medium">inertia (WCSS)</span> against{" "}
              <Code>k</Code>. Inertia always decreases as <Code>k</Code> grows
              (more centroids → tighter clusters), so we look for the{" "}
              <span className="italic">&quot;elbow&quot;</span> — the <Code>k</Code>{" "}
              at which the curve bends most sharply (max curvature / second
              derivative). Past that point, adding more clusters yields
              diminishing returns.
            </p>
            <div className="mt-2 rounded-lg border border-default-200 bg-default-50 p-3">
              <p className="font-mono text-xs text-default-800">
                inertia(k) = Σᵢ ‖xᵢ − c(labelᵢ, k)‖²
              </p>
            </div>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Silhouette method</h3>
            <p className="mb-2 text-default-600">
              For each point <Code>i</Code>:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-default-600">
              <li>
                <Code>aᵢ</Code> — mean distance from <Code>i</Code> to the other
                points in its own cluster (intra-cluster cohesion).
              </li>
              <li>
                <Code>bᵢ</Code> — mean distance from <Code>i</Code> to the points
                in the nearest <span className="italic">other</span> cluster
                (inter-cluster separation).
              </li>
              <li>
                <Code>sᵢ = (bᵢ − aᵢ) / max(aᵢ, bᵢ)</Code>, with{" "}
                <Code>sᵢ = 0</Code> for singleton clusters by convention.
              </li>
            </ul>
            <div className="mt-2 rounded-lg border border-default-200 bg-default-50 p-3">
              <p className="font-mono text-xs text-default-800">
                silhouette(k) = mean over all i of sᵢ
              </p>
            </div>
            <p className="mt-2 text-default-600">
              The silhouette ranges from <Code>−1</Code> (point assigned to the
              wrong cluster) through <Code>0</Code> (on the boundary) to{" "}
              <Code>1</Code> (perfectly separated). The system recommends the{" "}
              <Code>k</Code> that maximizes the mean silhouette. The K-Means
              engine caps silhouette computation at <Code>O(N²)</Code> — fine for
              the ~400-customer sample dataset.
            </p>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">Recommendation in the UI</h3>
            <p className="text-default-600">
              The Segmentation page renders both charts (elbow + silhouette) for{" "}
              <Code>k = 2..10</Code> and annotates the silhouette-argmax{" "}
              <Code>k</Code> with a teal dot. A &quot;Use optimal k&quot; button
              copies that <Code>k</Code> into the slider so the analyst can run
              K-Means at the recommended value with one click. The recommendation
              is advisory — the analyst can override it for domain reasons (e.g.
              &quot;I want exactly 3 segments for marketing&quot;).
            </p>
          </section>
        </Card.Content>
      </Card>

      {/* ── Card 7 — Evaluation Metrics ─────────────────────────────────── */}
      <Card>
        <SectionHeader
          icon={Gauge}
          title="Evaluation Metrics"
          description="Intrinsic clustering quality (K-Means) and segment-size balance (both methods)."
        />
        <Card.Content className="space-y-5 px-6 pb-6 pt-2 text-sm text-default-700">
          <p className="text-default-600">
            Implemented in <Code>src/lib/segmentation/metrics.ts</Code>{" "}
            (silhouette, Davies-Bouldin, Calinski-Harabasz, entropy, normalized
            entropy, Gini) and <Code>src/lib/segmentation/evaluation.ts</Code>{" "}
            (crossover matrix, segment narratives, full evaluation payload). All
            functions are pure.
          </p>

          <div className="overflow-x-auto rounded-lg border border-default-200">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="bg-default-100 text-left text-xs uppercase tracking-wide text-default-600">
                  <th className="px-3 py-2 font-semibold">Metric</th>
                  <th className="px-3 py-2 font-semibold">Formula</th>
                  <th className="px-3 py-2 font-semibold">Direction</th>
                  <th className="px-3 py-2 font-semibold">Applies to</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-default-200">
                {METRIC_TABLE.map((row) => (
                  <tr key={row.name} className="align-top hover:bg-default-50">
                    <td className="px-3 py-2 font-medium text-default-900">
                      {row.name}
                    </td>
                    <td className="px-3 py-2">
                      <code className="font-mono text-xs text-default-700">
                        {row.formula}
                      </code>
                    </td>
                    <td className="px-3 py-2 text-default-600">
                      {row.direction}
                    </td>
                    <td className="px-3 py-2 text-default-600">
                      {row.appliesTo}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-default-500">
            <span className="font-medium text-default-700">Reading the table:</span>{" "}
            Inertia, silhouette, Davies-Bouldin, and Calinski-Harabasz measure
            intrinsic K-Means clustering quality (cohesion and separation).
            Entropy and Gini measure segment-size balance and apply to both
            methods — a balanced segmentation (each segment holding a reasonable
            share of customers) is more actionable than one dominated by a single
            mega-segment.
          </p>

          <section>
            <h3 className="mb-1 font-medium text-default-900">
              Method comparison — crossover matrix
            </h3>
            <p className="text-default-600">
              The <span className="font-medium">crossover matrix</span> is the
              primary RFM-vs-K-Means comparison tool. For every (RFM segment,
              K-Means cluster) pair it counts how many customers fall into both.
              Row percentages reveal which K-Means cluster dominates each RFM
              segment, and column percentages reveal which RFM segment dominates
              each K-Means cluster. A strong alignment (e.g. Cluster 1 = 100%
              Champions) shows the data-driven and rule-based methods agree on
              the customer taxonomy.
            </p>
          </section>

          <section>
            <h3 className="mb-1 font-medium text-default-900">
              Rule-based segment narratives
            </h3>
            <p className="text-default-600">
              Each RFM segment gets a plain-English <span className="font-medium">
              description</span> (from <Code>SEGMENT_DESCRIPTIONS</Code>) and a
              suggested <span className="font-medium">marketing action</span> from
              a rule-based template (<Code>segmentAction</Code> in{" "}
              <Code>evaluation.ts</Code>). No external LLM API is called — the
              project stays self-contained and free to run, which matters for a
              student project. Example: Champions → &quot;Reward with exclusive
              perks and early access; ask for referrals and reviews. Avoid
              discounting — they&apos;ll buy at full price.&quot;
            </p>
          </section>
        </Card.Content>
      </Card>

      {/* ── Card 8 — System Performance Targets ─────────────────────────── */}
      <Card>
        <SectionHeader
          icon={Clock}
          title="System Performance Targets"
          description="Non-functional budget for the sample-sized dataset (≈3,000 rows, ≈400 customers)."
        />
        <Card.Content className="space-y-4 px-6 pb-6 pt-2 text-sm text-default-700">
          <p className="text-default-600">
            All heavy work runs server-side in the Next.js API routes — the
            client only renders results. K-Means is{" "}
            <Code>O(N · k · iter · d)</Code>, which is comfortable for these
            sizes; the diagnostics endpoint (9 K-Means runs + 9 silhouette
            passes) is the heaviest call and gets a loading state.
          </p>

          <div className="overflow-x-auto rounded-lg border border-default-200">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <thead>
                <tr className="bg-default-100 text-left text-xs uppercase tracking-wide text-default-600">
                  <th className="px-3 py-2 font-semibold">Operation</th>
                  <th className="px-3 py-2 font-semibold">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-default-200">
                {PERFORMANCE_TABLE.map((row) => (
                  <tr key={row.operation} className="align-top hover:bg-default-50">
                    <td className="px-3 py-2 text-default-700">
                      {row.operation}
                    </td>
                    <td className="px-3 py-2">
                      <code className="font-mono text-xs text-default-700">
                        {row.target}
                      </code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-default-500">
            Targets are from <Code>planning/03-evaluation-testing.md §1.6</Code>{" "}
            and are verified end-to-end via the Agent Browser prompts in §2.1 of
            the same document. The GET <Code>/api/metrics</Code> route, for
            instance, returns the full evaluation payload (intrinsic metrics +
            crossover matrix + narratives) in ~130 ms on the sample dataset —
            well under any of the budgets above.
          </p>
        </Card.Content>
      </Card>
    </div>
  );
}
