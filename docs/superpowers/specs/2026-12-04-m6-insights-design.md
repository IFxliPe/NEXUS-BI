# M6 — Explainable Insights: design

Date: 2026-12-04. Status: draft for owner approval.

## Intent

Turn the aggregates that `POST /api/v1/datasets/analyze` already computes into a short list of plain-language findings ("Revenue fell 18% in November compared with October"). Readers range from someone reviewing the portfolio to a business owner, so every sentence must be understandable without BI vocabulary and must show the numbers it rests on.

## Goals

- Rule-based findings computed in Python from the validated aggregates of the current filtered analysis.
- Each finding carries: the rule that produced it, severity, the figures (evidence), the baseline it was compared with, the active filters, and its limitations.
- Every rule has a fixed, documented threshold. If a rule's conditions are not met, it produces nothing.
- The UI shows the findings in the dashboard with the evidence visible and a "why this?" explanation (rule + threshold + limitations).

## Non-goals

- No LLM, no API keys, no external calls. AI explanations are postponed to a later milestone.
- No forecasting, anomaly detection by statistics, or seasonality models.
- No translation of the dashboard in this milestone (see Decisions).
- No persistence of findings.

## Anti-goals (failure even if it works)

- A figure in a finding that Python did not compute, or that does not match the dashboard.
- A finding stated with more confidence than the data supports (e.g. a "drop" caused by a partial last month, shown without a warning).
- Jargon a business owner would not understand.
- Severity shown by colour only.

## Constraints

- Decimal only, `ROUND_HALF_UP`, numbers serialised as JSON strings, same as M4. Ratios with 4 decimals (e.g. `"-0.1834"`).
- Reuse the existing `analyze` flow: findings are derived from `DatasetAnalysisResponse` after `compute_metrics`, so they always match the dashboard figures and filters.
- Frontend formats numbers with `src/lib/format.ts` (string-only decimal formatting), never with JS floats.
- Next.js 16: read `frontend/AGENTS.md` before frontend code.

## Approaches

1. **Backend computes structured findings, frontend writes the sentence from templates (chosen).** Figures come only from Python; wording lives in one frontend module, testable and translatable later.
2. Backend returns finished English sentences. Simpler, but mixes wording into the API and blocks translation.
3. Separate `/insights` endpoint. Re-reads and re-validates the CSV for data `analyze` already has. Double work, no gain.

Owner picked 1 on 2026-12-04.

## Design

### Backend

New `app/services/insights.py` with a pure function:

```python
def build_insights(analysis: DatasetAnalysisResponse) -> list[Insight]
```

Called at the end of `analyze_dataset`; result stored in a new field `insights: list[Insight]` on `DatasetAnalysisResponse`. Thresholds are module-level constants.

New schema in `app/schemas/metrics.py` (or `schemas/insights.py`):

```text
Insight
  rule: Literal["month_change", "concentration", "lowest_margin", "loss_making", "excluded_rows", "short_history"]
  severity: Literal["alert", "watch", "info"]
  dimension: Literal["month", "category", "region", "dataset"]
  subject: str | None        # month "YYYY-MM", category or region key; None for dataset
  values: dict[str, Decimal | int | str]   # evidence, decimals as strings
  baseline: dict[str, Decimal | int | str] # what it was compared with
  threshold: Decimal         # the threshold the rule applied
  limitations: list[Literal["partial_month", "few_rows", "excluded_rows"]]
```

Filters are not repeated per finding: they are the response's `filters`, and the UI shows them once above the list ("Based on: all dates, 3 categories").

### Rules (v1)

| Rule | Fires when | Severity | Evidence / baseline |
|---|---|---|---|
| `month_change` | `by_month` has ≥ 2 entries, the last two are consecutive calendar months, previous revenue > 0, and abs(revenue change) ≥ 10% | drop ≥ 25%: alert; drop ≥ 10%: watch; rise ≥ 10%: info | last month revenue, margin, change ratio / previous month revenue, margin |
| `concentration` | per dimension (category, region): ≥ 2 groups and one group's revenue share ≥ 50% of total | watch | group revenue, share / total revenue |
| `lowest_margin` | ≥ 2 categories with non-null margin; the lowest margin is ≥ 5 percentage points below the overall margin | watch | category margin / overall margin |
| `loss_making` | a category or region has gross profit < 0 | alert | group revenue, cost, gross profit / — |
| `excluded_rows` | excluded / total ≥ 5% | ≥ 20%: alert; else watch | excluded, total, ratio / — |
| `short_history` | `by_month` has < 2 entries (with ≥ 1 used row) | info | months available / 2 needed |

Limitations attached by the backend:

- `partial_month`: the last month in `period` does not end on its last calendar day. Attached to `month_change`. The UI says "November may be incomplete (data ends on Nov 14)".
- `few_rows`: the group or month behind a finding has fewer than 30 used lines.
- `excluded_rows`: attached to every finding when `excluded_rows` fired, so readers know figures leave some rows out.

Ordering: severity (alert, watch, info), then the rule order in the table, then subject. Maximum 8 findings; `loss_making` caps at 3 per dimension (worst first).

Edge cases: revenue 0 or null margins skip the rule (no division by zero); no used rows: empty list (the dashboard already shows its empty state).

### Frontend

- Types for `Insight` in `src/lib/api`.
- `src/lib/insights/templates.ts`: one function per rule returning `{ title, evidence, why }` strings, English only, using `src/lib/format.ts`. Plain words: "revenue", "profit margin", "share of sales".
- `src/components/dashboard/InsightList.tsx`: section "What stands out" placed below the KPI grid. Each finding: severity label as text plus icon ("Alert", "Watch", "Note"), title sentence, evidence line, collapsible "Why this?" (rule threshold, baseline, limitations). Empty list: "No notable findings with the current rules and filters."
- Loading and error states follow the existing dashboard (same request).

### Docs

`docs/METRICS.md`: new "Insights" section listing every rule, threshold, and limitation.

### Tests

- pytest: per rule, fires above threshold, silent below it and at boundary-minus-one, edge cases (zero revenue, null margin, single month, non-consecutive months, partial month), ordering and cap; an API test that `analyze` returns `insights`.
- vitest: each template renders the expected sentence from a fixture; empty list text.
- Browser check on `/upload` with the synthetic sample at 390 and 1440.

## Decisions (Claude's calls, owner may override)

- English-only templates for now; the whole `/upload` dashboard is English today. Translating dashboard + insights to es/fr/de is a separate later task.
- Thresholds above (10%, 25%, 50%, 5 pp, 5%, 20%, 30 lines, 8 max) are starting values chosen to avoid noise on the synthetic sample; adjustable constants.
- Insights ride on the existing `analyze` response; no new endpoint.

## Left to the builder

- Exact field names inside `values` and `baseline`.
- Icon choice and visual styling within existing dashboard tokens.
- Whether the schema lives in `schemas/metrics.py` or a new `schemas/insights.py`.
