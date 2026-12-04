import { useId } from "react";

import type { AnalysisFilters, Insight, InsightSeverity } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { SEVERITY_LABEL, describeInsight } from "@/lib/insights/templates";

/** Marks shown next to the severity word; the word carries the meaning. */
const SEVERITY_MARK: Record<InsightSeverity, { mark: string; className: string }> = {
  alert: { mark: "▲", className: "text-warn" },
  watch: { mark: "●", className: "text-warn" },
  info: { mark: "■", className: "text-accent" },
};

function describeFilters(filters: AnalysisFilters): string {
  const from = filters.date_from ? formatDate(filters.date_from) : null;
  const to = filters.date_to ? formatDate(filters.date_to) : null;
  const dates =
    from && to ? `${from} to ${to}` : from ? `from ${from}` : to ? `until ${to}` : "all dates";
  const categories =
    filters.categories.length === 0
      ? "all categories"
      : filters.categories.length === 1
        ? `category ${filters.categories[0]}`
        : `${filters.categories.length} categories`;
  return `Based on ${dates}, ${categories}.`;
}

function InsightCard({ insight }: { insight: Insight }) {
  const text = describeInsight(insight);
  const { mark, className } = SEVERITY_MARK[insight.severity];
  return (
    <li className="border border-line bg-surface px-4 py-4">
      <p className="text-small font-semibold uppercase tracking-wide">
        <span aria-hidden="true" className={className}>
          {mark}
        </span>{" "}
        {SEVERITY_LABEL[insight.severity]}
      </p>
      <p className="mt-2 font-medium">{text.title}</p>
      <p className="mt-1 text-small tabular-nums text-fg-soft">{text.evidence}</p>
      {text.notes.length > 0 && (
        <ul className="mt-2 space-y-1 text-small text-fg-mute">
          {text.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <details className="mt-3 text-small">
        <summary className="cursor-pointer text-fg-soft">Why this?</summary>
        <p className="mt-2 text-fg-mute">{text.why}</p>
      </details>
    </li>
  );
}

/**
 * Rule-based findings from the backend. This component only words and lays
 * them out; which findings exist and every figure come from Python.
 */
export function InsightList({ insights, filters }: { insights: Insight[]; filters: AnalysisFilters }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border border-line px-4 py-5 sm:px-6">
      <h3 id={id} className="font-semibold">
        What stands out
      </h3>
      <p className="mt-1 text-small text-fg-mute">{describeFilters(filters)}</p>
      {insights.length === 0 ? (
        <p className="mt-5 text-small text-fg-soft">No notable findings with the current rules and filters.</p>
      ) : (
        <ol className="mt-5 grid gap-3 lg:grid-cols-2">
          {insights.map((insight) => (
            <InsightCard key={`${insight.rule}-${insight.dimension}-${insight.subject ?? ""}`} insight={insight} />
          ))}
        </ol>
      )}
    </section>
  );
}
