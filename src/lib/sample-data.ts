// Deterministic UCI Online Retail-style synthetic transaction generator.
//
// Produces ~3000 line items across ~400 customers over a 1-year span with
// ~8% cancelled transactions and a skewed monetary distribution. Seeded RNG
// (mulberry32) makes output reproducible for evaluation.

import type { NormalizedTransaction } from "./types";

/** Seeded RNG (mulberry32) — deterministic, fast, good enough for sample data. */
function mulberry32(seed: number) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;

function randInt(rng: Rng, min: number, max: number): number {
  return Math.floor(min + rng() * (max - min + 1));
}

function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Weighted country list (UCI Online Retail is UK-dominated). */
const COUNTRIES: { name: string; weight: number }[] = [
  { name: "United Kingdom", weight: 0.915 },
  { name: "Germany", weight: 0.022 },
  { name: "France", weight: 0.018 },
  { name: "EIRE", weight: 0.015 },
  { name: "Netherlands", weight: 0.01 },
  { name: "Spain", weight: 0.007 },
  { name: "Belgium", weight: 0.005 },
  { name: "Switzerland", weight: 0.003 },
  { name: "Portugal", weight: 0.002 },
  { name: "Australia", weight: 0.0015 },
  { name: "Italy", weight: 0.0015 },
];

/** Representative UCI Online Retail products (code, description, base price). */
const PRODUCTS: { code: string; desc: string; price: number }[] = [
  { code: "85123A", desc: "WHITE HANGING HEART T-LIGHT HOLDER", price: 2.55 },
  { code: "71053", desc: "WHITE METAL LANTERN", price: 3.39 },
  { code: "84406B", desc: "CREAM CUPID HEARTS COAT HANGER", price: 2.75 },
  { code: "84029G", desc: "KNITTED UNION FLAG HOT WATER BOTTLE", price: 3.45 },
  { code: "84029E", desc: "RED WOOLLY HOTTIE WHITE HEART.", price: 3.25 },
  { code: "22752", desc: "SET 7 BABUSHKA NESTING BOXES", price: 6.75 },
  { code: "21730", desc: "GLASS STAR FROSTED T-LIGHT HOLDER", price: 4.25 },
  { code: "22633", desc: "HAND WARMER UNION JACK", price: 1.85 },
  { code: "22632", desc: "HAND WARMER RED POLKA DOT", price: 1.85 },
  { code: "84879", desc: "ASSORTED COLOUR BIRD ORNAMENT", price: 1.69 },
  { code: "22745", desc: "POPPY'S PLAYHOUSE BEDROOM ", price: 5.95 },
  { code: "22748", desc: "POPPY'S PLAYHOUSE KITCHEN", price: 5.95 },
  { code: "22749", desc: "FELTCRAFT PRINCESS CHARLOTTE DOLL", price: 8.95 },
  { code: "22310", desc: "IVORY KNITTED MUG COSY ", price: 2.95 },
  { code: "84969", desc: "BOX OF 6 ASSORTED COLOUR TEASPOONS", price: 2.45 },
  { code: "22623", desc: "BOX OF VINTAGE JIGSAW BLOCKS ", price: 4.95 },
  { code: "22622", desc: "BOX OF VINTAGE ALPHABET BLOCKS", price: 4.95 },
  { code: "20725", desc: "LUNCH BAG RED RETROSPOT", price: 1.65 },
  { code: "20724", desc: "LUNCH BAG  BLACK SKULL.", price: 1.65 },
  { code: "20728", desc: "LUNCH BAG CARS BLUE", price: 1.65 },
  { code: "20727", desc: "LUNCH BAG SUKI DESIGN", price: 1.65 },
  { code: "20726", desc: "LUNCH BAG WOODLAND", price: 1.65 },
  { code: "20723", desc: "LUNCH BAG RED RETROSPOT", price: 1.65 },
  { code: "20719", desc: "LUNCH BAG SQUIRREL DESIGN", price: 1.65 },
  { code: "20676", desc: "JUMBO BAG VINTAGE LEAF", price: 1.95 },
  { code: "20675", desc: "JUMBO BAG RED RETROSPOT", price: 1.95 },
  { code: "20669", desc: "JUMBO BAG PINK POLKADOT", price: 1.95 },
  { code: "21034", desc: "BAKING SET 9 PIECE POLKADOT PINK", price: 4.95 },
  { code: "21931", desc: "JUMBO STORAGE BAG SUKI", price: 1.45 },
  { code: "22111", desc: "SCOTTIE DOG BIRTHDAY CARD", price: 1.25 },
  { code: "85099B", desc: "JUMBO BAG RED RETROSPOT", price: 1.95 },
  { code: "85150", desc: "LADIES & GENTLEMEN METAL SIGN", price: 2.49 },
  { code: "85199", desc: "ROSES REGENCY TEACUP AND SAUCER ", price: 2.95 },
  { code: "84596A", desc: "WORLD WAR 2 GLIDERS ASSTD DESIGNS", price: 1.49 },
  { code: "84596B", desc: "SMALL CHINESE STYLE SCISSOR", price: 1.79 },
  { code: "37457", desc: "POP ART PUSH DOWN RUBBER", price: 1.25 },
  { code: "84978", desc: "SET OF 9 VINTAGE STAR DESIGN T-LIGHTS", price: 2.95 },
  { code: "84979", desc: "ASSORTED COLOURS SILK FAN", price: 1.85 },
  { code: "21086", desc: "SET/6 RED SPOTTY PAPER CUPS", price: 0.85 },
  { code: "21080", desc: "SET/6 RED SPOTTY PAPER PLATES", price: 0.85 },
  { code: "22112", desc: "VINTAGE CHRISTMAS CARD ASSORTMENT", price: 1.25 },
  { code: "22086", desc: "PAPER POCKET TRAVELING FAN", price: 0.95 },
  { code: "22138", desc: "BIRTHDAY CARD TEDDY/CAKE/CANDLE", price: 1.25 },
  { code: "22197", desc: "SMALL GLASS HEART T-LIGHT HOLDER", price: 2.36 },
  { code: "23254", desc: "CANDLEHOLDER PINK HANGING HEART", price: 2.95 },
  { code: "23203", desc: "JUMBO BAG DOGS", price: 1.95 },
  { code: "23170", desc: "REGENCIECAKESTAND 3 TIER", price: 12.75 },
  { code: "23166", desc: "MUG WOODLAND ANIMALS", price: 3.45 },
  { code: "22961", desc: "JAM MAKING SET WITH JARS", price: 4.25 },
  { code: "22960", desc: "JAM MAKING SET PRINTED", price: 3.95 },
  { code: "22910", desc: "PAPER CHAIN KIT 50'S CHRISTMAS ", price: 2.95 },
  { code: "22423", desc: "ROUND SNACK BOXES SET OF 4 WOODLAND", price: 3.75 },
  { code: "22411", desc: "SMALL HEART MEASURING SPOONS", price: 1.45 },
  { code: "22585", desc: "HEART OF WICKER ", price: 2.95 },
  { code: "22577", desc: "WOODEN STAR CHRISTMAS SCANDINAVIOUS", price: 1.25 },
  { code: "22578", desc: "WOODEN HEART CHRISTMAS SCANDINAVIOUS", price: 1.25 },
  { code: "22168", desc: "PUDDING BOWL DOT PINK", price: 1.45 },
  { code: "22151", desc: "REGENCY CAKESTAND 3 TIER GEM", price: 12.75 },
  { code: "20914", desc: "SET/12 RED RETROSPOT PAPER CUPS", price: 1.95 },
  { code: "20913", desc: "SET/12 RED RETROSPOT PAPER PLATES", price: 1.95 },
  { code: "20908", desc: "SET OF 9 HEART SHAPED PAPER CUPS", price: 1.65 },
  { code: "35975", desc: "3 HOOK HANGER MAGIC GARDEN", price: 2.95 },
  { code: "35964", desc: "LARGE HEART FELT HANGER", price: 2.45 },
  { code: "35955", desc: "HEART FELT HANGER SMALL", price: 1.85 },
  { code: "48138", desc: "DOORMAT UNION FLAG", price: 7.95 },
  { code: "48136", desc: "DOORMAT FANCY FOREST", price: 7.95 },
  { code: "84580", desc: "WORLD WAR 2 GLIDERS ASSTD DESIGNS", price: 1.49 },
  { code: "84568", desc: "PACK OF 6 SKULLS PAPER CUPS", price: 0.85 },
  { code: "82494L", desc: "CHILDRENS CUTLERY DOLLY GIRL ", price: 3.95 },
  { code: "79191", desc: "DOLLY GIRL LUNCH BOX", price: 2.95 },
  { code: "79165", desc: "CHILDS GARDEN FORK PINK", price: 3.45 },
  { code: "84991", desc: "60 TEATIME FAIRY CAKE CASES ", price: 0.55 },
  { code: "84992", desc: "72 SWEETHEART FAIRY CAKE CASES", price: 0.55 },
  { code: "84997", desc: "60 PASTEL FAIRY CAKE CASES", price: 0.55 },
  { code: "84597A", desc: "SET 2 TEA TOWELS I LOVE LONDON ", price: 2.95 },
  { code: "84597B", desc: "SET 2 TEA TOWELS VINTAGE CHRISTMAS", price: 2.95 },
  { code: "84598A", desc: "SET 2 TEA TOWELS TOAST", price: 2.95 },
  { code: "84596F", desc: "SET OF 6 HEART SHAPED PAPER CUPS", price: 1.45 },
  { code: "84988", desc: "SET OF 36 PANETTONE CAKE CASES", price: 0.95 },
  { code: "84992B", desc: "SET OF 9 VINTAGE STAR T-LIGHTS", price: 2.45 },
];

type CustomerTier = "high" | "mid" | "low" | "oneoff";

interface Customer {
  id: string;
  country: string;
  tier: CustomerTier;
  /** Per-customer price multiplier to create monetary skew. */
  spendMultiplier: number;
}

function pickCountry(rng: Rng): string {
  const r = rng();
  let acc = 0;
  for (const c of COUNTRIES) {
    acc += c.weight;
    if (r < acc) return c.name;
  }
  return "United Kingdom";
}

function makeCustomers(rng: Rng, count: number): Customer[] {
  const customers: Customer[] = [];
  for (let i = 0; i < count; i++) {
    const r = rng();
    let tier: CustomerTier;
    if (r < 0.04) tier = "high";
    else if (r < 0.22) tier = "mid";
    else if (r < 0.7) tier = "low";
    else tier = "oneoff";

    // Spend multiplier: high-tier customers spend more (log-skewed).
    const baseMult =
      tier === "high" ? 2.0 + rng() * 2.5 : tier === "mid" ? 1.0 + rng() * 1.2 : 0.4 + rng() * 0.8;

    customers.push({
      id: String(13000 + i),
      country: pickCountry(rng),
      tier,
      spendMultiplier: baseMult,
    });
  }
  return customers;
}

function invoicesForTier(rng: Rng, tier: CustomerTier): number {
  switch (tier) {
    case "high":
      return randInt(rng, 14, 22);
    case "mid":
      return randInt(rng, 6, 10);
    case "low":
      return randInt(rng, 2, 4);
    case "oneoff":
      return 1;
  }
}

/**
 * Generate a deterministic set of ~3000 normalized transactions.
 * @param seed RNG seed (default 42 for reproducible evaluation).
 */
export function generateSampleTransactions(
  seed = 42
): NormalizedTransaction[] {
  const rng = mulberry32(seed);
  const startDate = new Date("2010-12-01T09:00:00Z");
  const endDate = new Date("2011-11-30T17:00:00Z");
  const spanMs = endDate.getTime() - startDate.getTime();

  const customers = makeCustomers(rng, 400);
  const transactions: NormalizedTransaction[] = [];
  let invoiceCounter = 536400;

  for (const cust of customers) {
    const numInvoices = invoicesForTier(rng, cust.tier);
    for (let n = 0; n < numInvoices; n++) {
      invoiceCounter++;
      // Random date within span, biased slightly away from weekends.
      const date = new Date(startDate.getTime() + rng() * spanMs);
      const isCancelled = rng() < 0.08;
      const invoiceNo = isCancelled
        ? `C${invoiceCounter}`
        : String(invoiceCounter);

      // Each invoice has 1-4 line items.
      const numLines = randInt(rng, 1, 4);
      for (let l = 0; l < numLines; l++) {
        const product = pick(rng, PRODUCTS);
        let qty = randInt(rng, 1, 24);
        // ±10% price variation around product base, scaled by customer spend.
        const unitPrice =
          product.price * (1 + (rng() - 0.5) * 0.2) * cust.spendMultiplier;
        if (isCancelled) qty = -qty;
        const totalPrice = round2(qty * unitPrice);
        transactions.push({
          invoiceNo,
          stockCode: product.code,
          description: product.desc,
          quantity: qty,
          invoiceDate: date.toISOString(),
          unitPrice: Math.round(unitPrice * 1000) / 1000,
          totalPrice,
          customerId: cust.id,
          country: cust.country,
          isCancelled,
        });
      }
    }
  }

  // Sort by invoiceDate ascending for natural ordering.
  transactions.sort(
    (a, b) =>
      new Date(a.invoiceDate).getTime() - new Date(b.invoiceDate).getTime()
  );

  return transactions;
}

/** Quick stats for the generator (used by UI/preview, not persisted). */
export function sampleStats(rows: NormalizedTransaction[]) {
  const customers = new Set(rows.map((r) => r.customerId));
  const cancelled = rows.filter((r) => r.isCancelled).length;
  const dateMin = rows.length ? rows[0].invoiceDate : null;
  const dateMax = rows.length ? rows[rows.length - 1].invoiceDate : null;
  const revenue = rows
    .filter((r) => !r.isCancelled)
    .reduce((s, r) => s + r.totalPrice, 0);
  return {
    rowCount: rows.length,
    customerCount: customers.size,
    cancelledCount: cancelled,
    cancelledPct: rows.length ? (cancelled / rows.length) * 100 : 0,
    dateMin,
    dateMax,
    revenue: round2(revenue),
  };
}
