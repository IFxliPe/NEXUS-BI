"use client";

import { useEffect, useId, useRef, useState } from "react";

import { ApiError, validateDataset } from "@/lib/api/client";
import type { ColumnMapping, DatasetValidationResponse } from "@/lib/api/types";

import { Dashboard } from "@/components/dashboard/Dashboard";

import { ValidationReport } from "./ValidationReport";

type State =
  | { kind: "idle" }
  | { kind: "checking"; file: File }
  | { kind: "done"; file: File; report: DatasetValidationResponse }
  | { kind: "error"; file: File; message: string };

const SAMPLE_URL = "/samples/nexus-retail-sample-synthetic.csv";

/**
 * Upload a CSV, show the backend's validation report, and let the user fix
 * the column mapping. The file is checked by the backend and not stored.
 */
export function UploadWorkspace() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [draft, setDraft] = useState<ColumnMapping>({});
  const [dragging, setDragging] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const inputId = useId();

  useEffect(() => () => requestRef.current?.abort(), []);

  async function check(file: File, mapping?: ColumnMapping) {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setState({ kind: "checking", file });
    setShowDashboard(false);
    try {
      const report = await validateDataset(file, mapping, controller.signal);
      setDraft(report.mapping);
      setState({ kind: "done", file, report });
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      const message =
        error instanceof ApiError ? error.message : "The file could not be checked.";
      setState({ kind: "error", file, message });
    }
  }

  function pick(files: FileList | null) {
    const file = files?.[0];
    if (file) void check(file);
  }

  const busy = state.kind === "checking";
  const report = state.kind === "done" ? state.report : null;
  const usedColumns = new Set(Object.values(draft).filter((c): c is string => c !== null));
  const canAnalyze =
    report !== null &&
    report.missing_required.length === 0 &&
    (report.quality.valid_rows ?? 0) > 0;
  const mappingChanged =
    report !== null && report.fields.some((f) => (draft[f.name] ?? null) !== report.mapping[f.name]);

  return (
    <div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          pick(event.dataTransfer.files);
        }}
        className={`flex flex-col items-center gap-4 border border-dashed px-6 py-12 text-center transition-colors ${
          dragging ? "border-ice bg-surface" : "border-line"
        }`}
      >
        <p className="text-bone-soft">Drop a CSV file here, or</p>
        <label htmlFor={inputId} className="btn-primary cursor-pointer">
          Choose a CSV file
        </label>
        <input
          id={inputId}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            pick(event.target.files);
            // Allow choosing the same file again after editing it.
            event.target.value = "";
          }}
        />
        <p className="text-small text-bone-mute">
          CSV only, up to 5 MB and 50,000 rows. UTF-8 is preferred. The file is checked and
          not stored.
        </p>
        <a href={SAMPLE_URL} download className="link-quiet text-small">
          Download the synthetic sample file (invented data)
        </a>
      </div>

      <div aria-live="polite" className="mt-6 min-h-6">
        {state.kind === "checking" && (
          <p className="text-bone-soft">Checking {state.file.name}…</p>
        )}
        {state.kind === "error" && (
          <div role="alert" className="border border-gold/60 px-4 py-3">
            <p className="font-medium text-gold">{state.file.name} was not accepted</p>
            <p className="mt-1 text-bone-soft">{state.message}</p>
          </div>
        )}
      </div>

      {report && state.kind === "done" && (
        <>
          <section aria-labelledby="mapping-title" className="mt-10">
            <h2 id="mapping-title" className="text-xl font-semibold">
              Column mapping
            </h2>
            <p className="mt-2 text-small text-bone-mute">
              {report.mapping_source === "detected"
                ? "Detected from the column names. Change any field and check again."
                : "Your mapping. Change any field and check again."}
            </p>
            <form
              className="mt-6"
              onSubmit={(event) => {
                event.preventDefault();
                void check(state.file, draft);
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {report.fields.map((field) => {
                  const selectId = `${inputId}-${field.name}`;
                  const missing = field.required && !draft[field.name];
                  return (
                    <div key={field.name}>
                      <label htmlFor={selectId} className="block text-small text-bone-soft">
                        {field.label}
                        {field.required ? " (required)" : " (optional)"}
                      </label>
                      <select
                        id={selectId}
                        value={draft[field.name] ?? ""}
                        onChange={(event) =>
                          setDraft({ ...draft, [field.name]: event.target.value || null })
                        }
                        aria-invalid={missing}
                        className={`mt-1 min-h-11 w-full border bg-surface px-3 text-bone ${
                          missing ? "border-gold" : "border-line"
                        }`}
                      >
                        <option value="">Not mapped</option>
                        {report.columns.map((column) => (
                          <option
                            key={column}
                            value={column}
                            disabled={usedColumns.has(column) && draft[field.name] !== column}
                          >
                            {column}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
              <button type="submit" className="btn-primary mt-6 disabled:cursor-not-allowed disabled:opacity-50" disabled={!mappingChanged}>
                Check again with this mapping
              </button>
            </form>
          </section>
          <section aria-labelledby="dashboard-title" className="mt-12">
            <h2 id="dashboard-title" className="text-xl font-semibold">
              Dashboard
            </h2>
            {!canAnalyze ? (
              <p className="mt-2 text-small text-bone-mute">
                The dashboard needs every required field mapped and at least one valid row.
              </p>
            ) : showDashboard && !mappingChanged ? (
              <Dashboard file={state.file} mapping={report.mapping} />
            ) : (
              <>
                <p className="mt-2 text-small text-bone-mute">
                  {mappingChanged
                    ? "Check the file again with the new mapping before building the dashboard."
                    : report.status === "has_errors"
                      ? "Rows with errors are left out of every figure. The count is shown on the dashboard."
                      : "Revenue, cost, profit and margin, calculated by the backend from the valid rows."}
                </p>
                <button
                  type="button"
                  className="btn-primary mt-4 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={mappingChanged}
                  onClick={() => setShowDashboard(true)}
                >
                  Build the dashboard
                </button>
              </>
            )}
          </section>
          <ValidationReport report={report} />
        </>
      )}
    </div>
  );
}
