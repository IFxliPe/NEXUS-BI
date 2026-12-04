"""Response model for rule-based insights.

Every figure is a string (decimals keep their exact digits), so the client
only formats what Python computed. See docs/METRICS.md, "Insights".
"""

from typing import Literal

from pydantic import BaseModel

InsightRule = Literal[
    "month_change",
    "concentration",
    "lowest_margin",
    "loss_making",
    "excluded_rows",
    "short_history",
]
InsightSeverity = Literal["alert", "watch", "info"]
InsightDimension = Literal["month", "category", "region", "dataset"]
InsightLimitation = Literal["partial_month", "few_rows", "excluded_rows"]


class Insight(BaseModel):
    rule: InsightRule
    severity: InsightSeverity
    dimension: InsightDimension
    subject: str | None  # month "YYYY-MM", category or region key; None for the dataset
    values: dict[str, str]  # the evidence
    baseline: dict[str, str]  # what the evidence was compared with
    threshold: str  # the minimum that makes the rule fire
    limitations: list[InsightLimitation]
