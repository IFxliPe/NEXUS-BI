/**
 * API contract shared with the backend.
 *
 * These types mirror the Pydantic schemas in backend/app/schemas/.
 * Keep both sides in sync when a schema changes.
 */

export type Environment = "development" | "test" | "production";

/** Mirrors backend/app/schemas/health.py::HealthResponse */
export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  environment: Environment;
}

/** Mirrors backend/app/schemas/errors.py::ErrorResponse */
export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details: { field: string; message: string }[] | null;
  };
}

const ENVIRONMENTS: readonly Environment[] = ["development", "test", "production"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Runtime check: the network is untrusted input, so the shape is verified. */
export function isHealthResponse(value: unknown): value is HealthResponse {
  return (
    isRecord(value) &&
    value.status === "ok" &&
    typeof value.service === "string" &&
    typeof value.version === "string" &&
    ENVIRONMENTS.includes(value.environment as Environment)
  );
}

export function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  return (
    isRecord(value) &&
    isRecord(value.error) &&
    typeof value.error.code === "string" &&
    typeof value.error.message === "string"
  );
}

// ------------------------------------------------------------ datasets

export type DatasetStatus = "valid" | "has_errors" | "needs_mapping";
export type FieldKind = "text" | "date" | "integer" | "decimal";
export type ColumnType = "empty" | "integer" | "decimal" | "date" | "text";

/** Field name -> column name, or null when the field is not mapped. */
export type ColumnMapping = Record<string, string | null>;

/** Mirrors backend/app/schemas/datasets.py::DatasetValidationResponse */
export interface DatasetValidationResponse {
  status: DatasetStatus;
  file: {
    name: string;
    size_bytes: number;
    encoding: "utf-8" | "windows-1252";
    delimiter: "," | ";" | "\t";
  };
  fields: { name: string; label: string; kind: FieldKind; required: boolean }[];
  columns: string[];
  mapping: ColumnMapping;
  mapping_source: "detected" | "manual";
  missing_required: string[];
  preview: string[][];
  quality: {
    total_rows: number;
    valid_rows: number | null;
    invalid_rows: number | null;
    error_count: number;
    warning_count: number;
    blank_lines_skipped: number;
    duplicate_rows: number;
    distinct_order_ids: number | null;
    columns: {
      name: string;
      mapped_field: string | null;
      inferred_type: ColumnType;
      non_empty: number;
      missing: number;
      distinct: number;
    }[];
  };
  issues: {
    row: number;
    line: number;
    column: string | null;
    field: string | null;
    severity: "error" | "warning";
    code: string;
    message: string;
  }[];
  issues_truncated: boolean;
  notices: string[];
}

const DATASET_STATUSES: readonly DatasetStatus[] = ["valid", "has_errors", "needs_mapping"];

/** Shallow runtime check of the parts the UI relies on. */
export function isDatasetValidationResponse(value: unknown): value is DatasetValidationResponse {
  return (
    isRecord(value) &&
    DATASET_STATUSES.includes(value.status as DatasetStatus) &&
    isRecord(value.file) &&
    isRecord(value.quality) &&
    isRecord(value.mapping) &&
    Array.isArray(value.fields) &&
    Array.isArray(value.columns) &&
    Array.isArray(value.preview) &&
    Array.isArray(value.issues) &&
    Array.isArray(value.notices) &&
    Array.isArray(value.missing_required) &&
    Array.isArray(value.quality.columns)
  );
}

// ---------------------------------------------------------------- analysis

/**
 * Money and ratio values are decimal strings ("1234.50"), computed by the
 * backend. Format them for display; never recompute business figures here.
 */
export interface MetricValues {
  revenue: string;
  cost: string;
  gross_profit: string;
  /** Ratio with 4 decimals ("0.3125" = 31.25 %). Null when revenue is zero. */
  gross_margin: string | null;
  orders: number;
  lines: number;
  units: number;
}

export interface GroupMetrics extends MetricValues {
  key: string;
}

export interface AnalysisFilters {
  date_from: string | null;
  date_to: string | null;
  categories: string[];
}

export interface DatasetAnalysisResponse {
  filters: AnalysisFilters;
  rows: { total: number; valid: number; excluded: number; used: number };
  period: { first_date: string; last_date: string } | null;
  summary: MetricValues;
  by_month: GroupMetrics[];
  by_category: GroupMetrics[];
  by_region: GroupMetrics[];
  categories: string[];
  notices: string[];
  /** Rule-based findings, most severe first. See docs/METRICS.md, "Insights". */
  insights: Insight[];
}

export type InsightRule =
  | "month_change"
  | "concentration"
  | "lowest_margin"
  | "loss_making"
  | "excluded_rows"
  | "short_history";
export type InsightSeverity = "alert" | "watch" | "info";
export type InsightLimitation = "partial_month" | "few_rows" | "excluded_rows";

export interface Insight {
  rule: InsightRule;
  severity: InsightSeverity;
  dimension: "month" | "category" | "region" | "dataset";
  /** Month "YYYY-MM", category or region key; null for the whole dataset. */
  subject: string | null;
  /** Evidence. Every figure is a string computed by the backend. */
  values: Record<string, string>;
  /** What the evidence was compared with. */
  baseline: Record<string, string>;
  /** The minimum that makes the rule fire. */
  threshold: string;
  limitations: InsightLimitation[];
}

/** Shallow runtime check of the parts the UI relies on. */
export function isDatasetAnalysisResponse(value: unknown): value is DatasetAnalysisResponse {
  return (
    isRecord(value) &&
    isRecord(value.filters) &&
    isRecord(value.rows) &&
    isRecord(value.summary) &&
    typeof value.summary.revenue === "string" &&
    Array.isArray(value.by_month) &&
    Array.isArray(value.insights) &&
    Array.isArray(value.by_category) &&
    Array.isArray(value.by_region) &&
    Array.isArray(value.categories) &&
    Array.isArray(value.notices)
  );
}
