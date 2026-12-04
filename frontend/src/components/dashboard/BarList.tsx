"use client";

import { useState } from "react";

import type { GroupMetrics } from "@/lib/api/types";
import { formatCount, formatMoney, formatPercent, toPlotNumber } from "@/lib/format";

type Metric = "revenue" | "gross_profit" | "gross_margin";

function display(group: GroupMetrics, metric: Metric): string {
  return metric === "gross_margin" ? formatPercent(group.gross_margin) : formatMoney(group[metric]);
}

/**
 * Horizontal bar chart in HTML. One series, one hue, direct value labels.
 * Negative values grow left from the zero line and use the warning tone,
 * with the minus sign in the label so colour is never the only cue.
 * A group with no value (margin without revenue) gets no bar, only a note.
 */
export function BarList({
  groups,
  metric,
  limit = 12,
}: {
  groups: GroupMetrics[];
  metric: Metric;
  limit?: number;
}) {
  const [active, setActive] = useState<string | null>(null);
  const shown = groups.slice(0, limit);
  const values = shown.map((g) => (g[metric] === null ? null : toPlotNumber(g[metric])));
  const numbers = values.filter((v): v is number => v !== null);
  const max = Math.max(0, ...numbers);
  const min = Math.min(0, ...numbers);
  const span = max - min || 1;
  const zero = (-min / span) * 100;
  const detail = shown.find((g) => g.key === active) ?? null;

  return (
    <div>
      <ul className="space-y-2" onMouseLeave={() => setActive(null)}>
        {shown.map((group, index) => {
          const value = values[index];
          const left = value === null ? 0 : (Math.min(value, 0) - min) / span * 100;
          const width = value === null ? 0 : (Math.abs(value) / span) * 100;
          const negative = value !== null && value < 0;
          return (
            <li
              key={group.key}
              tabIndex={0}
              onMouseEnter={() => setActive(group.key)}
              onFocus={() => setActive(group.key)}
              onBlur={() => setActive(null)}
              className={`grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-3 py-1 outline-none sm:grid-cols-[minmax(0,10rem)_1fr_auto] focus-visible:ring-1 focus-visible:ring-ice ${
                active === group.key ? "bg-surface" : ""
              }`}
            >
              <span className="truncate text-small text-bone-soft" title={group.key}>
                {group.key}
              </span>
              <span className="relative h-3" aria-hidden="true">
                {min < 0 && (
                  <span className="absolute inset-y-[-4px] w-px bg-bone-mute" style={{ left: `${zero}%` }} />
                )}
                {value !== null && width > 0 && (
                  <span
                    className={`absolute inset-y-0 ${negative ? "rounded-l bg-gold" : "rounded-r bg-ice"}`}
                    style={{ left: `${left}%`, width: `max(${width}%, 2px)` }}
                  />
                )}
              </span>
              <span className="text-right text-small tabular-nums text-bone">
                {value === null ? <span className="text-bone-mute">No revenue</span> : display(group, metric)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 min-h-5 text-small text-bone-mute tabular-nums">
        {detail
          ? `${detail.key}: revenue ${formatMoney(detail.revenue)} · gross profit ${formatMoney(
              detail.gross_profit,
            )} · margin ${formatPercent(detail.gross_margin)} · ${formatCount(detail.orders)} orders`
          : "Hover or focus a bar for details."}
      </p>
      {groups.length > shown.length && (
        <p className="text-small text-bone-mute">
          Showing the top {shown.length} of {groups.length}. The table lists all of them.
        </p>
      )}
    </div>
  );
}
