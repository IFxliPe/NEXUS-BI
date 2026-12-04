"""Business metrics engine.

Deterministic, pure functions: bytes in, figures out. The formulas are
documented in docs/METRICS.md; keep the two in step.

Pandas and NumPy are not used: a file has at most a few tens of thousands
of rows, and Decimal gives exact money arithmetic, which floats do not.
"""

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from decimal import ROUND_HALF_UP, Decimal, localcontext

from app.core.errors import AppError
from app.schemas.metrics import (
    AnalysisFilters,
    DatasetAnalysisResponse,
    GroupMetrics,
    MetricValues,
    Period,
    RowCounts,
)
from app.services.csv_validation import (
    UploadLimits,
    check_manual_mapping,
    check_value,
    decode_csv_bytes,
    detect_delimiter,
    detect_mapping,
    parse_csv,
)
from app.services.dataset_schema import FIELDS_BY_NAME, REQUIRED_FIELDS
from app.services.insights import build_insights

MONEY = Decimal("0.01")
RATIO = Decimal("0.0001")
# Significant digits for intermediate results. With the field limits in
# dataset_schema, every sum fits exactly, so only the final rounding applies.
PRECISION = 60
UNSPECIFIED_REGION = "(not specified)"


@dataclass(frozen=True)
class OrderLine:
    order_id: str
    order_date: date
    category: str
    product: str | None
    region: str | None
    quantity: int
    unit_price: Decimal
    unit_cost: Decimal


@dataclass(frozen=True)
class LoadedDataset:
    lines: list[OrderLine]
    total_rows: int
    excluded_rows: int
    region_mapped: bool


def load_order_lines(
    raw: bytes,
    limits: UploadLimits,
    manual_mapping: dict[str, str | None] | None = None,
) -> LoadedDataset:
    """Parse the file with the same rules as validation and keep the valid rows.

    A row is excluded when it has the wrong number of values or any mapped
    field fails its check. Excluded rows are counted, never dropped silently.
    """
    if len(raw) > limits.max_bytes:
        raise AppError(
            413, "file_too_large",
            f"The file is larger than the {limits.max_bytes // (1024 * 1024)} MB limit.",
        )
    text, _ = decode_csv_bytes(raw)
    parsed = parse_csv(text, detect_delimiter(text), limits)
    header = parsed.header
    mapping = (
        detect_mapping(header) if manual_mapping is None
        else check_manual_mapping(manual_mapping, header)
    )
    missing = [name for name in REQUIRED_FIELDS if mapping[name] is None]
    if missing:
        labels = ", ".join(FIELDS_BY_NAME[name].label for name in missing)
        raise AppError(
            422, "mapping_incomplete",
            f"Map these required fields to a column before analysing: {labels}.",
        )
    positions = {name: header.index(column) for name, column in mapping.items() if column}
    width = len(header)

    lines: list[OrderLine] = []
    excluded = 0
    for record in parsed.rows:
        cells = [cell.strip() for cell in record]
        if len(cells) != width:
            excluded += 1
            continue
        values = {name: cells[position] for name, position in positions.items()}
        if any(check_value(FIELDS_BY_NAME[name], value) for name, value in values.items()):
            excluded += 1
            continue
        lines.append(OrderLine(
            order_id=values["order_id"],
            order_date=date.fromisoformat(values["order_date"]),
            category=values["category"],
            product=values.get("product") or None,
            region=values.get("region") or None,
            quantity=int(values["quantity"]),
            unit_price=Decimal(values["unit_price"]),
            unit_cost=Decimal(values["unit_cost"]),
        ))
    return LoadedDataset(
        lines=lines,
        total_rows=len(parsed.rows),
        excluded_rows=excluded,
        region_mapped=mapping["region"] is not None,
    )


# ---------------------------------------------------------------- figures


@dataclass
class _Totals:
    revenue: Decimal = Decimal(0)
    cost: Decimal = Decimal(0)
    units: int = 0
    lines: int = 0
    order_ids: set[str] = field(default_factory=set)

    def add(self, line: OrderLine) -> None:
        self.revenue += line.quantity * line.unit_price
        self.cost += line.quantity * line.unit_cost
        self.units += line.quantity
        self.lines += 1
        self.order_ids.add(line.order_id)


def _round(value: Decimal, step: Decimal) -> Decimal:
    rounded = value.quantize(step, rounding=ROUND_HALF_UP)
    # Never send "-0.00".
    return rounded.copy_abs() if rounded.is_zero() else rounded


def gross_margin(revenue: Decimal, cost: Decimal) -> Decimal | None:
    """(revenue - cost) / revenue, rounded to 4 decimals; None when revenue is 0."""
    if revenue == 0:
        return None
    with localcontext() as ctx:
        ctx.prec = PRECISION
        return _round((revenue - cost) / revenue, RATIO)


def _values(totals: _Totals) -> dict:
    return {
        "revenue": _round(totals.revenue, MONEY),
        "cost": _round(totals.cost, MONEY),
        "gross_profit": _round(totals.revenue - totals.cost, MONEY),
        "gross_margin": gross_margin(totals.revenue, totals.cost),
        "orders": len(totals.order_ids),
        "lines": totals.lines,
        "units": totals.units,
    }


def _groups(totals: dict[str, _Totals], chronological: bool = False) -> list[GroupMetrics]:
    if chronological:
        keys = sorted(totals)
    else:
        # Highest revenue first; ties broken by name so the order is stable.
        keys = sorted(totals, key=lambda key: (-totals[key].revenue, key))
    return [GroupMetrics(key=key, **_values(totals[key])) for key in keys]


def compute_metrics(dataset: LoadedDataset, filters: AnalysisFilters) -> DatasetAnalysisResponse:
    if filters.date_from and filters.date_to and filters.date_from > filters.date_to:
        raise AppError(422, "invalid_filter", "The start date is after the end date.")
    wanted = set(filters.categories)

    def matches(line: OrderLine) -> bool:
        return (
            (filters.date_from is None or line.order_date >= filters.date_from)
            and (filters.date_to is None or line.order_date <= filters.date_to)
            and (not wanted or line.category in wanted)
        )

    used = [line for line in dataset.lines if matches(line)]
    summary = _Totals()
    by_month: dict[str, _Totals] = defaultdict(_Totals)
    by_category: dict[str, _Totals] = defaultdict(_Totals)
    by_region: dict[str, _Totals] = defaultdict(_Totals)
    dates_per_order: dict[str, set[date]] = defaultdict(set)

    with localcontext() as ctx:
        ctx.prec = PRECISION
        for line in used:
            summary.add(line)
            by_month[line.order_date.strftime("%Y-%m")].add(line)
            by_category[line.category].add(line)
            if dataset.region_mapped:
                by_region[line.region or UNSPECIFIED_REGION].add(line)
            dates_per_order[line.order_id].add(line.order_date)

        notices: list[str] = []
        if dataset.excluded_rows:
            notices.append(
                f"{dataset.excluded_rows} row(s) have errors and are left out of every figure. "
                "Fix them in the file to include them."
            )
        if not used:
            notices.append("No rows match the filters.")
        elif summary.revenue == 0:
            notices.append("Revenue is zero, so gross margin is not available.")
        split_orders = sum(1 for dates in dates_per_order.values() if len(dates) > 1)
        if split_orders:
            notices.append(
                f"{split_orders} order ID(s) appear with more than one date. "
                "Each is counted once in the totals and once in each month it appears."
            )

        response = DatasetAnalysisResponse(
            filters=filters,
            rows=RowCounts(
                total=dataset.total_rows,
                valid=len(dataset.lines),
                excluded=dataset.excluded_rows,
                used=len(used),
            ),
            period=(
                Period(
                    first_date=min(line.order_date for line in used),
                    last_date=max(line.order_date for line in used),
                )
                if used else None
            ),
            summary=MetricValues(**_values(summary)),
            by_month=_groups(by_month, chronological=True),
            by_category=_groups(by_category),
            by_region=_groups(by_region),
            categories=sorted({line.category for line in dataset.lines}),
            notices=notices,
        )
    response.insights = build_insights(response)
    return response


def analyze_dataset(
    raw: bytes,
    limits: UploadLimits,
    manual_mapping: dict[str, str | None] | None,
    filters: AnalysisFilters,
) -> DatasetAnalysisResponse:
    return compute_metrics(load_order_lines(raw, limits, manual_mapping), filters)
