import type { GroupMetrics } from "@/lib/api/types";
import { formatCount, formatMoney, formatPercent } from "@/lib/format";

/** Table view of a breakdown: the accessible, exact alternative to each chart. */
export function GroupTable({
  caption,
  keyLabel,
  groups,
  formatKey = (key) => key,
}: {
  caption: string;
  keyLabel: string;
  groups: GroupMetrics[];
  formatKey?: (key: string) => string;
}) {
  return (
    <details className="mt-4">
      <summary className="link-quiet inline-block cursor-pointer text-small">Show as table</summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-small tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead className="text-bone-mute">
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-4 font-normal">{keyLabel}</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">Revenue</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">Cost</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">Gross profit</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">Margin</th>
              <th scope="col" className="py-2 text-right font-normal">Orders</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <tr key={group.key} className="border-b border-line/60">
                <th scope="row" className="py-2 pr-4 font-normal text-bone">{formatKey(group.key)}</th>
                <td className="py-2 pr-4 text-right">{formatMoney(group.revenue)}</td>
                <td className="py-2 pr-4 text-right">{formatMoney(group.cost)}</td>
                <td className="py-2 pr-4 text-right">{formatMoney(group.gross_profit)}</td>
                <td className="py-2 pr-4 text-right">{formatPercent(group.gross_margin)}</td>
                <td className="py-2 text-right">{formatCount(group.orders)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
