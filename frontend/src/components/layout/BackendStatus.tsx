"use client";

import { useCallback, useEffect, useState } from "react";

import { ApiError, getHealth } from "@/lib/api/client";
import type { HealthResponse } from "@/lib/api/types";

type State =
  | { kind: "checking" }
  | { kind: "online"; health: HealthResponse }
  | { kind: "offline"; message: string };

/**
 * Small live indicator of the backend health check (GET /api/v1/health).
 * It shows the backend's own answer, or why it could not be reached.
 */
export function BackendStatus() {
  const [state, setState] = useState<State>({ kind: "checking" });

  // Only sets state from async callbacks, so it is safe to start inside an effect.
  const check = useCallback((signal?: AbortSignal) => {
    getHealth(signal)
      .then((health) => setState({ kind: "online", health }))
      .catch((error: unknown) => {
        if (signal?.aborted) return;
        const message =
          error instanceof ApiError ? error.message : "The backend could not be reached.";
        setState({ kind: "offline", message });
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    check(controller.signal);
    return () => controller.abort();
  }, [check]);

  const dot =
    state.kind === "online"
      ? "bg-ice"
      : state.kind === "offline"
        ? "bg-gold"
        : "bg-bone-mute";

  return (
    <p className="flex items-center gap-2 text-small text-bone-mute" role="status" aria-live="polite">
      <span aria-hidden="true" className={`inline-block size-2 rounded-full ${dot}`} />
      {state.kind === "checking" && <span>API: checking…</span>}
      {state.kind === "online" && (
        <span>
          API online · {state.health.service} v{state.health.version} ·{" "}
          {state.health.environment}
        </span>
      )}
      {state.kind === "offline" && (
        <>
          <span>API offline · {state.message}</span>
          <button type="button" className="link-quiet" onClick={() => {
              setState({ kind: "checking" });
              check();
            }}
          >
            Retry
          </button>
        </>
      )}
    </p>
  );
}
