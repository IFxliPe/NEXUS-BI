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
