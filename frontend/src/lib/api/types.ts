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
