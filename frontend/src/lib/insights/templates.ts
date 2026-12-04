/**
 * Plain-language sentences for rule-based insights.
 *
 * The backend decides which findings exist and computes every figure; this
 * module only words them. Figures are formatted with lib/format (string
 * operations), so no number is recomputed here. English only for now, like
 * the rest of the dashboard.
 */

import type { Insight, InsightLimitation, InsightSeverity } from "@/lib/api/types";
import { formatCount, formatDate, formatMoney, formatMonth, formatPercent } from "@/lib/format";

export interface InsightText {
  title: string;
  evidence: string;
  why: string;
  notes: string[];
}

export const SEVERITY_LABEL: Record<InsightSeverity, string> = {
  alert: "Alert",
  watch: "Watch",
  info: "Note",
};

const DIMENSION_NOUN: Record<Insight["dimension"], [string, string]> = {
  month: ["month", "months"],
  category: ["category", "categories"],
  region: ["region", "regions"],
  dataset: ["dataset", "datasets"],
};

/** Ratio string -> percent; "" (no value) -> "—". */
function percent(ratio: string | undefined): string {
  return formatPercent(ratio ? ratio : null);
}

function unsigned(ratio: string): string {
  return ratio.startsWith("-") ? ratio.slice(1) : ratio;
}

function count(value: string | undefined): string {
  return formatCount(Number(value ?? 0));
}

function note(limitation: InsightLimitation, insight: Insight): string {
  switch (limitation) {
    case "partial_month":
      return `${formatMonth(insight.subject ?? "")} may be incomplete: data ends on ${formatDate(insight.values.last_date ?? "")}.`;
    case "few_rows":
      return "Based on fewer than 30 rows, so treat it with care.";
    case "excluded_rows":
      return "Some rows were left out because of errors.";
  }
}

export function describeInsight(insight: Insight): InsightText {
  const { values: v, baseline: b, subject } = insight;
  const notes = insight.limitations.map((limitation) => note(limitation, insight));
  const name = subject ?? "";
  switch (insight.rule) {
    case "month_change": {
      const month = formatMonth(name);
      const previous = formatMonth(b.month ?? "");
      const direction = (v.change ?? "").startsWith("-") ? "fell" : "rose";
      return {
        title: `Revenue ${direction} ${percent(unsigned(v.change ?? ""))} in ${month} compared with ${previous}.`,
        evidence: `${month}: ${formatMoney(v.revenue ?? "")} · ${previous}: ${formatMoney(b.revenue ?? "")}`,
        why: `Shown when revenue changes by at least ${percent(insight.threshold)} between two consecutive months.`,
        notes,
      };
    }
    case "concentration": {
      const [one, many] = DIMENSION_NOUN[insight.dimension];
      return {
        title: `${name} brings in ${percent(v.share)} of all revenue.`,
        evidence: `${formatMoney(v.revenue ?? "")} of ${formatMoney(b.total_revenue ?? "")} in sales, across ${count(b.groups)} ${many}`,
        why: `Shown when one ${one} brings in at least ${percent(insight.threshold)} of revenue.`,
        notes,
      };
    }
    case "lowest_margin":
      return {
        title: `${name} keeps the smallest share of each sale as profit: ${percent(v.gross_margin)}, against ${percent(b.gross_margin)} overall.`,
        evidence: `Sales ${formatMoney(v.revenue ?? "0")} · Profit margin ${percent(v.gross_margin)} · Overall ${percent(b.gross_margin)}`,
        why: `Shown when a category's profit margin is at least ${percent(insight.threshold).replace("%", "")} percentage points below the overall margin.`,
        notes,
      };
    case "loss_making":
      return {
        title: `${name} is losing money: costs are higher than sales.`,
        evidence: `Sales ${formatMoney(v.revenue ?? "")} · Costs ${formatMoney(v.cost ?? "")} · Result ${formatMoney(v.gross_profit ?? "")}`,
        why: `Shown when a ${DIMENSION_NOUN[insight.dimension][0]} has a negative result (sales minus costs).`,
        notes,
      };
    case "excluded_rows":
      return {
        title: `${count(v.excluded)} of ${count(v.total)} rows have errors and are left out of every figure.`,
        evidence: `${percent(v.share)} of the rows in the file`,
        why: `Shown when at least ${percent(insight.threshold)} of the rows have errors. Fix them in the file to include them.`,
        notes,
      };
    case "short_history":
      return {
        title: "There is only one month of data, so changes over time cannot be compared yet.",
        evidence: `${count(v.months)} month available · ${count(b.needed)} needed`,
        why: "Comparisons over time need at least two months of data.",
        notes,
      };
    default: {
      const unknown: never = insight.rule;
      throw new Error(`Unknown insight rule: ${String(unknown)}`);
    }
  }
}
