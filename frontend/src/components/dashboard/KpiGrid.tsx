import type { MetricValues } from "@/lib/api/types";
import { formatCount, formatMoney, formatPercent } from "@/lib/format";

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border border-line bg-surface px-4 py-4">
      <dt className="text-small text-bone-mute">{label}</dt>
      <dd className="mt-2 font-display text-2xl font-semibold tabular-nums sm:text-3xl">{value}</dd>
      {note && <dd className="mt-1 text-small text-bone-mute">{note}</dd>}
    </div>
  );
}

/** Headline figures. Every value is a backend string, formatted for display only. */
export function KpiGrid({ summary }: { summary: MetricValues }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi label="Revenue" value={formatMoney(summary.revenue)} />
      <Kpi label="Gross profit" value={formatMoney(summary.gross_profit)} />
      <Kpi
        label="Gross margin"
        value={formatPercent(summary.gross_margin)}
        note={summary.gross_margin === null ? "Not defined: revenue is zero" : undefined}
      />
      <Kpi label="Cost" value={formatMoney(summary.cost)} />
      <Kpi label="Orders" value={formatCount(summary.orders)} />
      <Kpi label="Order lines" value={formatCount(summary.lines)} />
      <Kpi label="Units sold" value={formatCount(summary.units)} />
    </dl>
  );
}
