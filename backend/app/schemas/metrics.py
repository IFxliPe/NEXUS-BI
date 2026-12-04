"""Response models for the metrics engine.

Money and ratio values are Decimal and are sent as JSON strings
(for example "1234.50"), so no precision is lost on the way to the client.
"""

from datetime import date
from decimal import Decimal

from pydantic import BaseModel

from app.schemas.insights import Insight


class MetricValues(BaseModel):
    revenue: Decimal  # 2 decimals
    cost: Decimal  # 2 decimals
    gross_profit: Decimal  # 2 decimals
    # Ratio with 4 decimals (0.3125 = 31.25 %). Null when revenue is zero.
    gross_margin: Decimal | None
    orders: int  # distinct order IDs
    lines: int  # rows used
    units: int  # sum of quantity


class GroupMetrics(MetricValues):
    key: str


class AnalysisFilters(BaseModel):
    date_from: date | None
    date_to: date | None
    categories: list[str]


class RowCounts(BaseModel):
    total: int  # data rows in the file
    valid: int  # rows that passed validation
    excluded: int  # rows with errors, left out of every figure
    used: int  # valid rows that match the filters


class Period(BaseModel):
    first_date: date
    last_date: date


class DatasetAnalysisResponse(BaseModel):
    filters: AnalysisFilters
    rows: RowCounts
    # Date range of the rows used. Null when no row is used.
    period: Period | None
    summary: MetricValues
    by_month: list[GroupMetrics]  # key "YYYY-MM", oldest first
    by_category: list[GroupMetrics]  # highest revenue first
    by_region: list[GroupMetrics]  # empty when no region column is mapped
    # Every category in the valid rows, before filtering (for filter controls).
    categories: list[str]
    notices: list[str]
    # Rule-based findings, most severe first (see docs/METRICS.md, "Insights").
    insights: list[Insight] = []
