"""Unit tests for the metrics engine.

Expected values are worked out by hand from the rows below (see docs/METRICS.md).
"""

import random
from datetime import date
from decimal import Decimal

import pytest

from app.core.errors import AppError
from app.schemas.metrics import AnalysisFilters
from app.services.csv_validation import UploadLimits
from app.services.metrics import (
    MONEY,
    _round,
    analyze_dataset,
    gross_margin,
    load_order_lines,
)

LIMITS = UploadLimits(max_bytes=1024 * 1024, max_rows=1000, max_columns=20)
NO_FILTERS = AnalysisFilters(date_from=None, date_to=None, categories=[])
HEADER = "order_id,order_date,category,product,region,quantity,unit_price,unit_cost"
ROWS = [
    "A1,2025-01-05,Home,Lamp,North,2,10.00,6.00",  # revenue 20.00, cost 12.00
    "A1,2025-01-05,Garden,Hose,North,1,5.50,2.25",  # revenue 5.50, cost 2.25
    "A2,2025-01-20,Home,Rug,,3,7.333,4.10",  # revenue 21.999, cost 12.30
    "A3,2025-02-02,Garden,Seeds,South,4,0.99,0.40",  # revenue 3.96, cost 1.60
    "B1,2025-02-10,Home,Bad,South,x,1,1",  # invalid quantity: excluded
]


def csv_bytes(*rows: str, header: str = HEADER) -> bytes:
    return ("\n".join([header, *rows]) + "\n").encode()


def analyze(content: bytes, filters: AnalysisFilters = NO_FILTERS, mapping=None):
    return analyze_dataset(content, LIMITS, mapping, filters)


def money(group) -> tuple:
    return (str(group.revenue), str(group.cost), str(group.gross_profit), str(group.gross_margin))


def test_summary_matches_hand_calculation() -> None:
    result = analyze(csv_bytes(*ROWS))

    # revenue 51.459, cost 28.15, profit 23.309, margin 23.309 / 51.459 = 0.45296...
    assert money(result.summary) == ("51.46", "28.15", "23.31", "0.4530")
    assert (result.summary.orders, result.summary.lines, result.summary.units) == (3, 4, 10)
    assert (result.rows.total, result.rows.valid, result.rows.excluded, result.rows.used) == (5, 4, 1, 4)
    assert (result.period.first_date, result.period.last_date) == (date(2025, 1, 5), date(2025, 2, 2))


def test_excluded_rows_are_reported() -> None:
    result = analyze(csv_bytes(*ROWS))

    assert any("1 row(s) have errors" in notice for notice in result.notices)


def test_breakdowns() -> None:
    result = analyze(csv_bytes(*ROWS))

    assert [(g.key, *money(g), g.orders) for g in result.by_month] == [
        ("2025-01", "47.50", "26.55", "20.95", "0.4410", 2),
        ("2025-02", "3.96", "1.60", "2.36", "0.5960", 1),
    ]
    # Highest revenue first. Order A1 has lines in both categories.
    assert [(g.key, *money(g), g.orders) for g in result.by_category] == [
        ("Home", "42.00", "24.30", "17.70", "0.4214", 2),
        ("Garden", "9.46", "3.85", "5.61", "0.5930", 2),
    ]
    assert [(g.key, str(g.revenue)) for g in result.by_region] == [
        ("North", "25.50"), ("(not specified)", "22.00"), ("South", "3.96"),
    ]
    assert result.categories == ["Garden", "Home"]


def test_no_region_column_gives_no_region_breakdown() -> None:
    header = "order_id,order_date,category,quantity,unit_price,unit_cost"
    result = analyze(csv_bytes("A1,2025-01-05,Home,1,2,1", header=header))

    assert result.by_region == []


def test_zero_revenue_gives_unavailable_margin() -> None:
    result = analyze(csv_bytes("A1,2025-01-05,Home,,,2,0,1.50"))

    assert money(result.summary) == ("0.00", "3.00", "-3.00", "None")
    assert result.summary.gross_margin is None
    assert any("Revenue is zero" in notice for notice in result.notices)


def test_margin_is_negative_when_cost_exceeds_price() -> None:
    result = analyze(csv_bytes("A1,2025-01-05,Home,,,1,1,2"))

    assert money(result.summary) == ("1.00", "2.00", "-1.00", "-1.0000")


def test_gross_margin_rounds_half_up() -> None:
    # 2469 / 20000 = 0.12345 exactly: half-up gives 0.1235 (half-even would give 0.1234).
    assert gross_margin(Decimal(20000), Decimal(17531)) == Decimal("0.1235")
    assert gross_margin(Decimal(0), Decimal(5)) is None


def test_no_negative_zero() -> None:
    assert str(_round(Decimal("-0.001"), MONEY)) == "0.00"


def test_decimal_arithmetic_is_exact() -> None:
    # With floats, 0.1 + 0.2 = 0.30000000000000004.
    result = analyze(csv_bytes("A1,2025-01-05,Home,,,1,0.1,0", "A2,2025-01-05,Home,,,1,0.2,0"))

    assert result.summary.revenue == Decimal("0.30")


def test_repeated_order_id_counts_one_order_and_every_line() -> None:
    row = "A1,2025-01-05,Home,Lamp,North,1,10,4"
    result = analyze(csv_bytes(row, row, "A1,2025-01-05,Home,Rug,North,1,5,1"))

    # Exact duplicate rows are kept, as the validation report says.
    assert (result.summary.orders, result.summary.lines, str(result.summary.revenue)) == (1, 3, "25.00")


def test_order_with_two_dates_is_reported() -> None:
    result = analyze(csv_bytes("A1,2025-01-31,Home,,,1,1,0", "A1,2025-02-01,Home,,,1,1,0"))

    assert result.summary.orders == 1
    assert [g.orders for g in result.by_month] == [1, 1]
    assert any("more than one date" in notice for notice in result.notices)


def test_date_filter_is_inclusive() -> None:
    filters = AnalysisFilters(date_from=date(2025, 1, 20), date_to=date(2025, 2, 2), categories=[])
    result = analyze(csv_bytes(*ROWS), filters)

    assert result.rows.used == 2
    assert str(result.summary.revenue) == "25.96"  # 21.999 + 3.96
    assert result.categories == ["Garden", "Home"]  # filter controls see every category


def test_category_filter() -> None:
    filters = AnalysisFilters(date_from=None, date_to=None, categories=["Garden"])
    result = analyze(csv_bytes(*ROWS), filters)

    assert money(result.summary) == ("9.46", "3.85", "5.61", "0.5930")
    assert [g.key for g in result.by_category] == ["Garden"]


def test_filter_with_no_match() -> None:
    filters = AnalysisFilters(date_from=date(2030, 1, 1), date_to=None, categories=[])
    result = analyze(csv_bytes(*ROWS), filters)

    assert money(result.summary) == ("0.00", "0.00", "0.00", "None")
    assert result.period is None
    assert result.by_month == result.by_category == []
    assert "No rows match the filters." in result.notices


def test_start_date_after_end_date_is_rejected() -> None:
    filters = AnalysisFilters(date_from=date(2025, 2, 1), date_to=date(2025, 1, 1), categories=[])
    with pytest.raises(AppError) as error:
        analyze(csv_bytes(*ROWS), filters)
    assert error.value.code == "invalid_filter"


def test_missing_required_mapping_is_rejected() -> None:
    with pytest.raises(AppError) as error:
        analyze(csv_bytes("A1,2025-01-05,Home,1,2", header="order_id,order_date,category,quantity,unit_price"))
    assert error.value.code == "mapping_incomplete"


def test_out_of_range_values_are_excluded() -> None:
    dataset = load_order_lines(csv_bytes("A1,2025-01-05,Home,,,1000000001,1,1"), LIMITS)

    assert (dataset.total_rows, dataset.excluded_rows, dataset.lines) == (1, 1, [])


def test_results_do_not_depend_on_row_order() -> None:
    shuffled = ROWS[:]
    random.Random(7).shuffle(shuffled)

    first = analyze(csv_bytes(*ROWS)).model_dump()
    assert analyze(csv_bytes(*ROWS)).model_dump() == first
    assert analyze(csv_bytes(*shuffled)).model_dump() == first
