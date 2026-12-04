"""Unit tests for the rule-based insights engine (see docs/METRICS.md, "Insights").

Each test builds a DatasetAnalysisResponse by hand, so the rules are checked
without going through CSV parsing.
"""

import calendar
from datetime import date
from decimal import Decimal

from app.schemas.metrics import (
    AnalysisFilters,
    DatasetAnalysisResponse,
    GroupMetrics,
    MetricValues,
    Period,
    RowCounts,
)
from app.services.insights import build_insights

D = Decimal
NO_FILTERS = AnalysisFilters(date_from=None, date_to=None, categories=[])


def _margin(revenue: Decimal, cost: Decimal) -> Decimal | None:
    if revenue == 0:
        return None
    return ((revenue - cost) / revenue).quantize(D("0.0001"))


def _group(key: str, revenue, cost, lines: int = 50) -> GroupMetrics:
    revenue, cost = D(str(revenue)), D(str(cost))
    return GroupMetrics(
        key=key,
        revenue=revenue,
        cost=cost,
        gross_profit=revenue - cost,
        gross_margin=_margin(revenue, cost),
        orders=lines,
        lines=lines,
        units=lines,
    )


def make_analysis(
    months=(),
    categories=(("All", 1000, 600),),
    regions=(),
    total: int = 100,
    excluded: int = 0,
    last_date: date | None = None,
    first_date: date | None = None,
) -> DatasetAnalysisResponse:
    """months/categories/regions: tuples of (key, revenue, cost[, lines])."""
    by_month = [_group(*m) for m in months]
    by_category = [_group(*c) for c in categories]
    by_region = [_group(*r) for r in regions]
    revenue = sum((g.revenue for g in by_category), D(0))
    cost = sum((g.cost for g in by_category), D(0))
    lines = sum(g.lines for g in by_category)
    period = None
    if by_month:
        first_y, first_m = map(int, by_month[0].key.split("-"))
        last_y, last_m = map(int, by_month[-1].key.split("-"))
        if last_date is None:
            last_date = date(last_y, last_m, calendar.monthrange(last_y, last_m)[1])
        period = Period(first_date=first_date or date(first_y, first_m, 1), last_date=last_date)
    return DatasetAnalysisResponse(
        filters=NO_FILTERS,
        rows=RowCounts(total=total, valid=total - excluded, excluded=excluded, used=lines),
        period=period,
        summary=MetricValues(
            revenue=revenue,
            cost=cost,
            gross_profit=revenue - cost,
            gross_margin=_margin(revenue, cost),
            orders=lines,
            lines=lines,
            units=lines,
        ),
        by_month=by_month,
        by_category=by_category,
        by_region=by_region,
        categories=[g.key for g in by_category],
        notices=[],
    )


def rules(insights, rule):
    return [i for i in insights if i.rule == rule]


TWO_MONTHS = (("2025-10", 1000, 600), ("2025-11", 700, 400))


# --- month_change -----------------------------------------------------------


def test_month_change_drop_alert():
    [found] = rules(build_insights(make_analysis(months=TWO_MONTHS)), "month_change")
    assert found.severity == "alert"
    assert found.dimension == "month"
    assert found.subject == "2025-11"
    assert found.values["change"] == "-0.3000"
    assert found.values["revenue"] == "700"
    assert found.baseline["month"] == "2025-10"
    assert found.baseline["revenue"] == "1000"
    assert found.threshold == "0.10"
    assert found.limitations == []


def test_month_change_drop_watch():
    months = (("2025-10", 1000, 600), ("2025-11", 850, 400))
    [found] = rules(build_insights(make_analysis(months=months)), "month_change")
    assert found.severity == "watch"
    assert found.values["change"] == "-0.1500"


def test_month_change_rise_info():
    months = (("2025-10", 1000, 600), ("2025-11", 1100, 400))
    [found] = rules(build_insights(make_analysis(months=months)), "month_change")
    assert found.severity == "info"
    assert found.values["change"] == "0.1000"


def test_month_change_below_threshold():
    months = (("2025-10", 1000, 600), ("2025-11", 901, 400))
    assert rules(build_insights(make_analysis(months=months)), "month_change") == []


def test_month_change_at_threshold():
    months = (("2025-10", 1000, 600), ("2025-11", 900, 400))
    [found] = rules(build_insights(make_analysis(months=months)), "month_change")
    assert found.severity == "watch"


def test_month_change_needs_consecutive_months():
    months = (("2025-01", 1000, 600), ("2025-03", 500, 400))
    assert rules(build_insights(make_analysis(months=months)), "month_change") == []


def test_month_change_across_year_end():
    months = (("2024-12", 1000, 600), ("2025-01", 500, 400))
    [found] = rules(build_insights(make_analysis(months=months)), "month_change")
    assert found.baseline["month"] == "2024-12"


def test_month_change_partial_month():
    analysis = make_analysis(months=TWO_MONTHS, last_date=date(2025, 11, 14))
    [found] = rules(build_insights(analysis), "month_change")
    assert "partial_month" in found.limitations
    assert found.values["last_date"] == "2025-11-14"


def test_month_change_partial_previous_month():
    analysis = make_analysis(months=TWO_MONTHS, first_date=date(2025, 10, 15))
    [found] = rules(build_insights(analysis), "month_change")
    assert found.limitations == ["partial_month"]
    assert found.values["first_date"] == "2025-10-15"


def test_month_change_first_date_in_older_month_is_not_partial():
    months = (("2025-09", 1000, 600), *TWO_MONTHS)
    analysis = make_analysis(months=months, first_date=date(2025, 9, 15))
    [found] = rules(build_insights(analysis), "month_change")
    assert found.limitations == []


def test_month_change_few_rows():
    months = (("2025-10", 1000, 600), ("2025-11", 700, 400, 29))
    [found] = rules(build_insights(make_analysis(months=months)), "month_change")
    assert "few_rows" in found.limitations
    months = (("2025-10", 1000, 600), ("2025-11", 700, 400, 30))
    [found] = rules(build_insights(make_analysis(months=months)), "month_change")
    assert "few_rows" not in found.limitations


def test_month_change_previous_month_zero_revenue():
    months = (("2025-10", 0, 0), ("2025-11", 700, 400))
    assert rules(build_insights(make_analysis(months=months)), "month_change") == []


# --- short_history ----------------------------------------------------------


def test_short_history():
    analysis = make_analysis(months=(("2025-10", 1000, 600),))
    [found] = rules(build_insights(analysis), "short_history")
    assert found.severity == "info"
    assert found.dimension == "dataset"
    assert found.subject is None
    assert found.values["months"] == "1"
    assert found.baseline["needed"] == "2"


def test_no_used_rows_no_insights():
    analysis = make_analysis(months=(), categories=())
    assert build_insights(analysis) == []


# --- concentration ----------------------------------------------------------


def test_concentration_category():
    analysis = make_analysis(categories=(("A", 600, 300), ("B", 400, 200)))
    [found] = rules(build_insights(analysis), "concentration")
    assert found.dimension == "category"
    assert found.subject == "A"
    assert found.severity == "watch"
    assert found.values["share"] == "0.6000"
    assert found.baseline["total_revenue"] == "1000"
    assert found.baseline["groups"] == "2"


def test_concentration_below_threshold_and_single_group():
    analysis = make_analysis(categories=(("A", 499, 300), ("B", 498, 200), ("C", 3, 1)))
    assert rules(build_insights(analysis), "concentration") == []
    analysis = make_analysis(categories=(("A", 600, 300),))
    assert rules(build_insights(analysis), "concentration") == []


def test_concentration_region():
    analysis = make_analysis(
        categories=(("A", 500, 300), ("B", 500, 300)),
        regions=(("North", 800, 500), ("South", 200, 100)),
    )
    found = rules(build_insights(analysis), "concentration")
    assert [(i.dimension, i.subject) for i in found] == [
        ("category", "A"),
        ("region", "North"),
    ]


def test_concentration_region_ignored_when_unmapped():
    analysis = make_analysis(categories=(("A", 500, 300), ("B", 500, 300)), regions=())
    assert all(i.dimension != "region" for i in build_insights(analysis))


# --- lowest_margin ----------------------------------------------------------


def test_lowest_margin():
    # Margins 0.40, 0.30, 0.10; overall (700 - 480) / 700 = 0.3143.
    analysis = make_analysis(
        categories=(("A", 300, 180), ("B", 300, 210), ("C", 100, 90)),
    )
    [found] = rules(build_insights(analysis), "lowest_margin")
    assert found.subject == "C"
    assert found.values["gross_margin"] == "0.1000"
    assert found.baseline["gross_margin"] == "0.3143"
    assert found.threshold == "0.05"


def test_lowest_margin_gap_too_small():
    # Margins 0.30 and 0.26; overall 0.28: the gap is 0.02.
    analysis = make_analysis(categories=(("A", 500, 350), ("B", 500, 370)))
    assert rules(build_insights(analysis), "lowest_margin") == []


# --- loss_making ------------------------------------------------------------


def test_loss_making():
    analysis = make_analysis(categories=(("A", 1000, 500), ("B", 100, 150)))
    [found] = rules(build_insights(analysis), "loss_making")
    assert found.severity == "alert"
    assert found.subject == "B"
    assert found.values["gross_profit"] == "-50"


def test_loss_making_capped_worst_first():
    analysis = make_analysis(
        categories=(
            ("A", 5000, 1000),
            ("B", 100, 110),
            ("C", 100, 140),
            ("D", 100, 120),
            ("E", 100, 130),
        ),
    )
    found = rules(build_insights(analysis), "loss_making")
    assert [i.subject for i in found] == ["C", "E", "D"]


# --- excluded_rows ----------------------------------------------------------


def test_excluded_rows_levels():
    [found] = rules(build_insights(make_analysis(excluded=5)), "excluded_rows")
    assert found.severity == "watch"
    assert found.values == {"excluded": "5", "total": "100", "share": "0.0500"}
    [found] = rules(build_insights(make_analysis(excluded=20)), "excluded_rows")
    assert found.severity == "alert"
    assert rules(build_insights(make_analysis(excluded=4)), "excluded_rows") == []


def test_excluded_rows_marks_other_insights():
    analysis = make_analysis(months=TWO_MONTHS, excluded=10)
    insights = build_insights(analysis)
    others = [i for i in insights if i.rule != "excluded_rows"]
    assert others
    assert all("excluded_rows" in i.limitations for i in others)


# --- robustness and order ---------------------------------------------------


def test_zero_revenue_no_crash():
    analysis = make_analysis(
        months=(("2025-10", 0, 0), ("2025-11", 0, 0)),
        categories=(("A", 0, 0), ("B", 0, 0)),
        regions=(("North", 0, 0),),
    )
    assert build_insights(analysis) == []


def test_order_and_cap():
    analysis = make_analysis(
        months=TWO_MONTHS,
        categories=(
            ("A", 5000, 1000),
            ("B", 100, 110),
            ("C", 100, 140),
            ("D", 100, 120),
            ("E", 100, 130),
        ),
        regions=(("North", 4000, 3000), ("South", 100, 200), ("West", 100, 300)),
        excluded=30,
    )
    insights = build_insights(analysis)
    assert len(insights) == 8
    rank = {"alert": 0, "watch": 1, "info": 2}
    assert [rank[i.severity] for i in insights] == sorted(rank[i.severity] for i in insights)
