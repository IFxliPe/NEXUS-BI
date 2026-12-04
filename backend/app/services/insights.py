"""Rule-based insights computed from a finished analysis.

The rules only read figures that the metrics engine already computed, so every
number in an insight matches the dashboard. A rule whose conditions are not met
produces nothing. Thresholds are documented in docs/METRICS.md ("Insights").
"""

import calendar
from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal, localcontext

from app.schemas.insights import Insight, InsightDimension, InsightLimitation
from app.schemas.metrics import DatasetAnalysisResponse, GroupMetrics

MONTH_CHANGE_MIN = Decimal("0.10")
MONTH_DROP_ALERT = Decimal("0.25")
CONCENTRATION_MIN = Decimal("0.50")
MARGIN_GAP_MIN = Decimal("0.05")
EXCLUDED_WATCH = Decimal("0.05")
EXCLUDED_ALERT = Decimal("0.20")
LOSS_THRESHOLD = Decimal("0")
MONTHS_NEEDED = 2
FEW_ROWS = 30
MAX_INSIGHTS = 8
MAX_LOSS_PER_DIMENSION = 3

RATIO = Decimal("0.0001")
PRECISION = 60
SEVERITY_RANK = {"alert": 0, "watch": 1, "info": 2}
RULE_ORDER = {
    rule: index
    for index, rule in enumerate(
        ["loss_making", "month_change", "excluded_rows", "concentration", "lowest_margin", "short_history"]
    )
}


def _ratio(value: Decimal) -> Decimal:
    rounded = value.quantize(RATIO, rounding=ROUND_HALF_UP)
    return rounded.copy_abs() if rounded.is_zero() else rounded


def _text(value: Decimal | int | None) -> str:
    return "" if value is None else str(value)


def _few_rows(lines: int) -> list[InsightLimitation]:
    return ["few_rows"] if lines < FEW_ROWS else []


def _next_month(key: str) -> str:
    year, month = map(int, key.split("-"))
    return f"{year + 1}-01" if month == 12 else f"{year}-{month + 1:02d}"


def _month_change(analysis: DatasetAnalysisResponse) -> list[Insight]:
    if len(analysis.by_month) < MONTHS_NEEDED or analysis.period is None:
        return []
    previous, last = analysis.by_month[-2], analysis.by_month[-1]
    if _next_month(previous.key) != last.key or previous.revenue <= 0:
        return []
    change = _ratio((last.revenue - previous.revenue) / previous.revenue)
    if abs(change) < MONTH_CHANGE_MIN:
        return []
    if change <= -MONTH_DROP_ALERT:
        severity = "alert"
    elif change < 0:
        severity = "watch"
    else:
        severity = "info"
    first_date, last_date = analysis.period.first_date, analysis.period.last_date
    month_end = calendar.monthrange(last_date.year, last_date.month)[1]
    # Either compared month may be cut short: the data ends inside the last
    # month, or starts inside the previous one (for example a date filter).
    last_cut = last_date.day != month_end
    previous_cut = first_date.strftime("%Y-%m") == previous.key and first_date.day != 1
    limitations: list[InsightLimitation] = []
    if last_cut or previous_cut:
        limitations.append("partial_month")
    limitations += _few_rows(last.lines)
    return [
        Insight(
            rule="month_change",
            severity=severity,
            dimension="month",
            subject=last.key,
            values={
                "revenue": _text(last.revenue),
                "gross_margin": _text(last.gross_margin),
                "change": _text(change),
                "lines": _text(last.lines),
                "first_date": first_date.isoformat(),
                "last_date": last_date.isoformat(),
            },
            baseline={
                "month": previous.key,
                "revenue": _text(previous.revenue),
                "gross_margin": _text(previous.gross_margin),
            },
            threshold=_text(MONTH_CHANGE_MIN),
            limitations=limitations,
        )
    ]


def _concentration(groups: list[GroupMetrics], dimension: InsightDimension) -> list[Insight]:
    total = sum((group.revenue for group in groups), Decimal(0))
    if len(groups) < 2 or total <= 0:
        return []
    top = max(groups, key=lambda group: group.revenue)  # first of the highest on ties
    share = _ratio(top.revenue / total)
    if share < CONCENTRATION_MIN:
        return []
    return [
        Insight(
            rule="concentration",
            severity="watch",
            dimension=dimension,
            subject=top.key,
            values={"revenue": _text(top.revenue), "share": _text(share)},
            baseline={"total_revenue": _text(total), "groups": _text(len(groups))},
            threshold=_text(CONCENTRATION_MIN),
            limitations=_few_rows(top.lines),
        )
    ]


def _lowest_margin(analysis: DatasetAnalysisResponse) -> list[Insight]:
    overall = analysis.summary.gross_margin
    with_margin = [group for group in analysis.by_category if group.gross_margin is not None]
    if overall is None or len(with_margin) < 2:
        return []
    lowest = min(with_margin, key=lambda group: group.gross_margin)
    if overall - lowest.gross_margin < MARGIN_GAP_MIN:
        return []
    return [
        Insight(
            rule="lowest_margin",
            severity="watch",
            dimension="category",
            subject=lowest.key,
            values={"gross_margin": _text(lowest.gross_margin), "revenue": _text(lowest.revenue)},
            baseline={"gross_margin": _text(overall)},
            threshold=_text(MARGIN_GAP_MIN),
            limitations=_few_rows(lowest.lines),
        )
    ]


def _loss_making(groups: list[GroupMetrics], dimension: InsightDimension) -> list[Insight]:
    losing = sorted(
        (group for group in groups if group.gross_profit < LOSS_THRESHOLD),
        key=lambda group: (group.gross_profit, group.key),
    )
    return [
        Insight(
            rule="loss_making",
            severity="alert",
            dimension=dimension,
            subject=group.key,
            values={
                "revenue": _text(group.revenue),
                "cost": _text(group.cost),
                "gross_profit": _text(group.gross_profit),
            },
            baseline={},
            threshold=_text(LOSS_THRESHOLD),
            limitations=_few_rows(group.lines),
        )
        for group in losing[:MAX_LOSS_PER_DIMENSION]
    ]


def _excluded_rows(analysis: DatasetAnalysisResponse) -> list[Insight]:
    rows = analysis.rows
    if rows.total == 0:
        return []
    share = _ratio(Decimal(rows.excluded) / Decimal(rows.total))
    if share < EXCLUDED_WATCH:
        return []
    return [
        Insight(
            rule="excluded_rows",
            severity="alert" if share >= EXCLUDED_ALERT else "watch",
            dimension="dataset",
            subject=None,
            values={"excluded": _text(rows.excluded), "total": _text(rows.total), "share": _text(share)},
            baseline={},
            threshold=_text(EXCLUDED_WATCH),
            limitations=[],
        )
    ]


def _short_history(analysis: DatasetAnalysisResponse) -> list[Insight]:
    if analysis.rows.used == 0 or len(analysis.by_month) >= MONTHS_NEEDED:
        return []
    return [
        Insight(
            rule="short_history",
            severity="info",
            dimension="dataset",
            subject=None,
            values={"months": _text(len(analysis.by_month))},
            baseline={"needed": _text(MONTHS_NEEDED)},
            threshold=_text(MONTHS_NEEDED),
            limitations=[],
        )
    ]


def _sorted(insights: Iterable[Insight]) -> list[Insight]:
    # Stable sort: within a rule, the order each rule chose (worst first) stays.
    return sorted(insights, key=lambda i: (SEVERITY_RANK[i.severity], RULE_ORDER[i.rule]))


def build_insights(analysis: DatasetAnalysisResponse) -> list[Insight]:
    """Findings for one analysis, most severe first, at most MAX_INSIGHTS."""
    if analysis.rows.used == 0:
        found = _excluded_rows(analysis)
        return _sorted(found)[:MAX_INSIGHTS]
    with localcontext() as ctx:
        ctx.prec = PRECISION
        found = [
            *_loss_making(analysis.by_category, "category"),
            *_loss_making(analysis.by_region, "region"),
            *_month_change(analysis),
            *_concentration(analysis.by_category, "category"),
            *_concentration(analysis.by_region, "region"),
            *_lowest_margin(analysis),
            *_short_history(analysis),
        ]
        excluded = _excluded_rows(analysis)
    if excluded:
        for insight in found:
            insight.limitations.append("excluded_rows")
    return _sorted([*found, *excluded])[:MAX_INSIGHTS]
