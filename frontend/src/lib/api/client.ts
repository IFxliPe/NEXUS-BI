import { isApiErrorResponse, isHealthResponse, type HealthResponse } from "./types";

/**
 * Base URL of the NEXUS BI backend.
 * NEXT_PUBLIC_ variables are inlined at build time (see frontend/.env.example).
 */
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");

const API_PREFIX = "/api/v1";
const DEFAULT_TIMEOUT_MS = 5000;

/** Error raised for any failed API call, with a code the UI can switch on. */
export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function getJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(DEFAULT_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${API_PREFIX}${path}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: combined,
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    if (timeout.aborted) throw new ApiError("timeout", "The backend did not answer in time.");
    // Network failure, backend down, or blocked by CORS: the browser hides which one.
    throw new ApiError("unreachable", "The backend could not be reached.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (isApiErrorResponse(body)) {
      throw new ApiError(body.error.code, body.error.message, response.status);
    }
    throw new ApiError("http_error", `Unexpected status ${response.status}.`, response.status);
  }
  return body;
}

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const body = await getJson("/health", signal);
  if (!isHealthResponse(body)) {
    throw new ApiError("invalid_response", "The backend answer does not match the contract.");
  }
  return body;
}
