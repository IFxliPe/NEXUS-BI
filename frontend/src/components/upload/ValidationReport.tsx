import type { DatasetValidationResponse } from "@/lib/api/types";

const STATUS_TEXT: Record<DatasetValidationResponse["status"], { label: string; tone: string }> = {
  valid: { label: "Valid: every row passed the checks", tone: "text-ice" },
  has_errors: { label: "Some rows have errors", tone: "text-gold" },
  needs_mapping: { label: "Map the required fields to continue", tone: "text-gold" },
};

const DELIMITER_NAME = { ",": "comma", ";": "semicolon", "\t": "tab" } as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="border border-line px-4 py-3">
      <dt className="text-small text-bone-mute">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** Read-only view of the backend's validation report. Every number comes from the backend. */
export function ValidationReport({ report }: { report: DatasetValidationResponse }) {
  const { quality, file } = report;
  const status = STATUS_TEXT[report.status];
  const fieldLabel = new Map(report.fields.map((f) => [f.name, f.label]));
  const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-US"));

  return (
    <div className="mt-12 space-y-12">
      <section aria-labelledby="summary-title">
        <h2 id="summary-title" className="text-xl font-semibold">
          Summary
        </h2>
        <p className={`mt-2 font-medium ${status.tone}`} role="status">
          {status.label}
        </p>
        <p className="mt-1 text-small text-bone-mute">
          {file.name} · {formatBytes(file.size_bytes)} · {file.encoding.toUpperCase()} ·{" "}
          {DELIMITER_NAME[file.delimiter]}-separated
        </p>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Rows in file" value={fmt(quality.total_rows)} />
          <Stat label="Valid rows" value={fmt(quality.valid_rows)} />
          <Stat label="Rows with errors" value={fmt(quality.invalid_rows)} />
          <Stat label="Warnings" value={fmt(quality.warning_count)} />
        </dl>
        {quality.valid_rows === null && (
          <p className="mt-3 text-small text-bone-mute">
            Row counts appear once all required fields are mapped.
          </p>
        )}
        {report.notices.length > 0 && (
          <ul className="mt-6 list-disc space-y-1 pl-5 text-small text-bone-soft">
            {report.notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        )}
      </section>

      {report.issues.length > 0 && (
        <section aria-labelledby="issues-title">
          <h2 id="issues-title" className="text-xl font-semibold">
            Issues
          </h2>
          <p className="mt-2 text-small text-bone-mute">
            {quality.error_count.toLocaleString("en-US")} error(s) and{" "}
            {quality.warning_count.toLocaleString("en-US")} warning(s).
            {report.issues_truncated && ` Showing the first ${report.issues.length}.`} Rows are
            counted from the first data row; the line is the line in the file.
          </p>
          <ul className="mt-4 max-h-96 divide-y divide-line overflow-y-auto border border-line text-small">
            {report.issues.map((issue, index) => (
              <li key={index} className="flex flex-wrap gap-x-3 gap-y-1 px-4 py-2">
                <span className={issue.severity === "error" ? "text-gold" : "text-bone-mute"}>
                  {issue.severity === "error" ? "Error" : "Warning"}
                </span>
                <span className="tabular-nums text-bone-mute">
                  Row {issue.row} (line {issue.line})
                  {issue.column !== null && ` · ${issue.column}`}
                </span>
                <span className="min-w-0 break-words text-bone">{issue.message}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="preview-title">
        <h2 id="preview-title" className="text-xl font-semibold">
          Preview
        </h2>
        <p className="mt-2 text-small text-bone-mute">
          First {report.preview.length} of {fmt(quality.total_rows)} rows, exactly as in the file.
        </p>
        <div className="mt-4 overflow-x-auto border border-line" tabIndex={0} aria-label="Data preview, scrollable">
          <table className="w-full text-left text-small">
            <thead className="bg-surface text-bone-soft">
              <tr>
                {report.columns.map((column) => (
                  <th key={column} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {report.preview.map((row, r) => (
                <tr key={r}>
                  {report.columns.map((column, c) => (
                    <td key={column} className="max-w-64 truncate whitespace-nowrap px-3 py-1.5" title={row[c]}>
                      {row[c] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="quality-title">
        <h2 id="quality-title" className="text-xl font-semibold">
          Column quality
        </h2>
        <div className="mt-4 overflow-x-auto border border-line" tabIndex={0} aria-label="Column quality, scrollable">
          <table className="w-full text-left text-small">
            <thead className="bg-surface text-bone-soft">
              <tr>
                {["Column", "Mapped to", "Looks like", "Filled", "Empty", "Distinct"].map((h) => (
                  <th key={h} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {quality.columns.map((col) => (
                <tr key={col.name}>
                  <td className="px-3 py-1.5">{col.name}</td>
                  <td className="px-3 py-1.5 text-bone-soft">
                    {col.mapped_field ? fieldLabel.get(col.mapped_field) : "—"}
                  </td>
                  <td className="px-3 py-1.5 text-bone-soft">{col.inferred_type}</td>
                  <td className="px-3 py-1.5">{fmt(col.non_empty)}</td>
                  <td className={`px-3 py-1.5 ${col.missing > 0 ? "text-gold" : ""}`}>{fmt(col.missing)}</td>
                  <td className="px-3 py-1.5">{fmt(col.distinct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-small text-bone-mute">
          {fmt(quality.duplicate_rows)} exact duplicate row(s)
          {quality.distinct_order_ids !== null &&
            ` · ${fmt(quality.distinct_order_ids)} distinct order IDs (an order can span several rows)`}
          .
        </p>
      </section>
    </div>
  );
}
