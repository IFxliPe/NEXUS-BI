# Metrics engine — formulas and rules

Source: `backend/app/services/metrics.py`. Tests: `backend/tests/test_metrics.py` and `backend/tests/test_analyze_api.py`. If a formula changes, change this file, the code and the tests together.

Endpoint: `POST /api/v1/datasets/analyze` (multipart). Fields:

| Field | Required | Format |
|---|---|---|
| `file` | yes | CSV file, same rules as `/datasets/validate` |
| `mapping` | no | JSON object, field name to column name (as in validation) |
| `date_from`, `date_to` | no | `YYYY-MM-DD`, inclusive |
| `categories` | no | JSON array of category names; empty means all |

Nothing is stored. Every figure comes from this engine; the frontend only formats it.

## Unit of data

One row is one order line. The fields are described in `backend/app/services/dataset_schema.py`.

## Formulas

For each order line *i*:

- line revenue = quantity × unit_price
- line cost = quantity × unit_cost

For any set of lines (the whole file after filters, one month, one category, one region):

- **Revenue** = Σ line revenue
- **Cost** = Σ line cost
- **Gross profit** = Revenue − Cost
- **Gross margin** = Gross profit ÷ Revenue, given as a ratio (`0.3125` = 31.25 %)
- **Orders** = number of distinct `order_id` values
- **Lines** = number of rows used
- **Units** = Σ quantity

Revenue is gross sales: the dataset has no discount, tax or return fields, so none are applied.

## Precision and rounding

- Arithmetic uses Python `Decimal`, never floats, so `0.10 + 0.20` is exactly `0.30`.
- Sums are exact. Input limits (quantity ≤ 1,000,000,000; unit price and unit cost ≤ 1,000,000,000,000) keep them within the 60 significant digits used.
- Rounding happens once, at the end, with **round half up**: money to 2 decimals, margin to 4 decimals.
- Gross profit and gross margin are computed from the unrounded revenue and cost, so gross profit can differ by 0.01 from (rounded revenue − rounded cost).
- For the same reason, the rounded group figures may not add up exactly to the rounded total.
- A rounded zero is always `0.00`, never `-0.00`.
- Money and ratios are sent as JSON strings to keep their exact decimal value.

## Edge cases

| Case | Behaviour |
|---|---|
| Revenue is zero | Gross margin is `null` ("not available"), never infinity or an error. A notice says why. |
| Cost above price | Gross profit and margin are negative. This is valid data. |
| Row with an error (bad number, bad date, missing required value, wrong number of columns, value out of range) | Excluded from every figure and counted in `rows.excluded`, with a notice. The validation report lists the reasons. |
| Empty optional value (`product`, `region`) | The row is used. In the region breakdown it appears under `(not specified)`. |
| No `region` column mapped | `by_region` is an empty list. |
| Required field not mapped | The request is rejected with `422 mapping_incomplete`. |
| Same `order_id` on several rows | Normal: an order has one row per product. All rows count; the order counts once in **Orders**. |
| Exact duplicate rows | Kept and counted, as the validation report already announces. They are not merged, because two identical lines can be real (the same product bought twice in one order). |
| Same `order_id` with different dates | Counted once in the totals and once in each month it appears. A notice reports how many. |
| An order spanning several categories, months or regions | Counted once in each group it touches, so group order counts can add up to more than the total. |
| No row matches the filters | All money is `0.00`, margin is `null`, `period` is `null`, breakdowns are empty, with a notice. |
| `date_from` after `date_to`, or a malformed filter | Rejected with `422 invalid_filter`. |

## Breakdowns and ordering

- `by_month`: key `YYYY-MM`, oldest first.
- `by_category`, `by_region`: highest revenue first; equal revenue sorted by name.
- `categories`: every category in the valid rows, before filters, sorted by name (for filter controls).

Results do not depend on row order: the same file, in any order, gives the same response (tested).

## Insights

`build_insights` (`backend/app/services/insights.py`) reads the finished analysis and returns plain findings in the `insights` field. It only uses figures already in the response, so every number matches the dashboard. A rule whose conditions are not met produces nothing. No AI is involved.

Each insight has `rule`, `severity` (`alert`, `watch`, `info`), `dimension`, `subject`, `values` (evidence), `baseline` (what it was compared with), `threshold` (the minimum that makes the rule fire) and `limitations`. All figures are strings; ratios have 4 decimals, rounded half-up.

| Rule | Fires when | Severity |
|---|---|---|
| `month_change` | at least 2 months, the last two are consecutive calendar months, previous revenue > 0, and `abs(last - previous) / previous >= 0.10` | drop of 25 % or more: alert; other drops: watch; rises: info |
| `concentration` | per category and per region: at least 2 groups, and the top group's share of revenue is `>= 0.50` | watch |
| `lowest_margin` | at least 2 categories with a margin, and the lowest margin is at least 0.05 (5 percentage points) below the overall margin | watch |
| `loss_making` | a category or region has gross profit `< 0`; at most 3 per dimension, worst first | alert |
| `excluded_rows` | `excluded / total >= 0.05` | 0.20 or more: alert; else watch |
| `short_history` | rows are used but there is only 1 month | info |

Limitations:

- `partial_month` (on `month_change`): the data ends before the last day of the last month, or starts after the first day of the previous month (for example because of a date filter). One of the compared months may be incomplete and the change misleading. `values` carries `first_date` and `last_date` so the reader sees the range.
- `few_rows`: the month or group behind the finding has fewer than 30 rows.
- `excluded_rows`: added to every other finding when the `excluded_rows` rule fires.

Order: severity first (alert, watch, info), then rule (`loss_making`, `month_change`, `excluded_rows`, `concentration`, `lowest_margin`, `short_history`), keeping each rule's own order. At most 8 insights. No rows used: only `excluded_rows` can appear.

## Export

`POST /api/v1/datasets/export` takes the same form fields as `analyze` (file, mapping, date_from, date_to, categories), runs the same analysis and returns it as a CSV report (`app/services/report.py`). It does no arithmetic of its own: every figure is the string the analysis computed. Nothing is stored.

- Response: `text/csv; charset=utf-8`, UTF-8 with BOM (so Excel reads accents), CRLF line ends, `Content-Disposition: attachment; filename="<file stem>-summary.csv"` (stem reduced to `A-Z a-z 0-9 _ -`, at most 60 characters, `dataset` when empty), `Cache-Control: no-store`. CORS exposes `Content-Disposition` so the browser can use that name.
- Layout: a block of `label,value` lines (generation time in UTC, source file name, filters, period, row counts, currency and rounding notes); a blank line; a table `section,key,revenue,cost,gross_profit,gross_margin,orders,lines,units` with one `summary` row and the `month`, `category` and `region` rows in the dashboard order; then, when present, an insights table (`rule,severity,dimension,subject,values,baseline,threshold,limitations`, evidence as `key=value; ...`) and a `notice` list. An empty `gross_margin` means not available (zero revenue).
- Formula injection (OWASP "CSV Injection"): every text cell that can come from the upload (source file name, filter categories, category and region keys, insight subjects and evidence) is prefixed with `'` when its first non-space character is `=`, `+`, `-`, `@`, tab, CR, LF or a full-width `＝ ＋ － ＠`. Figures computed by the backend are not escaped, so a negative profit (`-5.00`) stays a number. The source file name keeps any "synthetic" label, so a report from the sample file says it is synthetic data.
- Errors: the same as `analyze` (`{"error": {...}}` JSON with 4xx).
