// Shared types for the Customer Segmentation System data layer.

/** Raw CSV row shape (UCI Online Retail columns, as strings from papaparse). */
export interface CsvTransactionRow {
  InvoiceNo: string;
  StockCode: string;
  Description: string;
  Quantity: string;
  InvoiceDate: string;
  UnitPrice: string;
  CustomerID: string;
  Country: string;
}

/** A normalized transaction ready to persist to the database. */
export interface NormalizedTransaction {
  invoiceNo: string;
  stockCode: string;
  description: string;
  quantity: number;
  invoiceDate: string; // ISO string
  unitPrice: number;
  totalPrice: number;
  customerId: string;
  country: string;
  isCancelled: boolean;
}

/** Dataset summary used in the list view. */
export interface DatasetSummary {
  id: string;
  name: string;
  source: "upload" | "sample";
  ownerId: string;
  rowCount: number;
  dateMin: string | null; // ISO string
  dateMax: string | null; // ISO string
  createdAt: string; // ISO string
  /** Customer count (distinct CustomerID). */
  customerCount: number;
}

/** Single transaction row returned by the explorer API. */
export interface TransactionRow {
  id: string;
  invoiceNo: string;
  stockCode: string;
  description: string | null;
  quantity: number;
  invoiceDate: string; // ISO string
  unitPrice: number;
  totalPrice: number;
  customerId: string;
  country: string | null;
  isCancelled: boolean;
}

export interface PaginatedTransactions {
  rows: TransactionRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CsvValidationResult {
  ok: boolean;
  errors: string[];
  missingColumns: string[];
  rowCount: number;
  /** First 10 normalized rows for preview. */
  preview: NormalizedTransaction[];
  /** All normalized rows (only populated when ok). */
  rows: NormalizedTransaction[];
}

/** Standard JSON API error envelope. */
export interface ApiError {
  error: string;
  details?: string;
}
