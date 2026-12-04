"""Canonical schema for a retail sales dataset.

Every uploaded CSV is mapped onto these fields. One row is one order line:
an order can have several rows (one per product), so a repeated order_id
is normal and is not an error.
"""

import re
from dataclasses import dataclass
from typing import Literal

FieldKind = Literal["text", "date", "integer", "decimal"]


@dataclass(frozen=True)
class FieldSpec:
    name: str
    label: str
    kind: FieldKind
    required: bool
    aliases: tuple[str, ...]
    # Smallest accepted value for numeric fields (inclusive).
    min_value: int | None = None
    # Largest accepted value (inclusive). Keeps sums far inside the precision
    # used by the metrics engine and rejects obvious typos.
    max_value: int | None = None


MAX_QUANTITY = 1_000_000_000
MAX_AMOUNT = 1_000_000_000_000

FIELDS: tuple[FieldSpec, ...] = (
    FieldSpec(
        "order_id", "Order ID", "text", True,
        ("order_id", "order", "order_number", "order_no", "invoice", "invoice_id",
         "invoice_no", "invoice_number", "transaction_id"),
    ),
    FieldSpec(
        "order_date", "Order date", "date", True,
        ("order_date", "date", "invoice_date", "transaction_date", "sale_date", "sales_date"),
    ),
    FieldSpec(
        "category", "Category", "text", True,
        ("category", "product_category", "category_name"),
    ),
    FieldSpec(
        "product", "Product", "text", False,
        ("product", "product_name", "item", "item_name", "sku", "description"),
    ),
    FieldSpec(
        "region", "Region", "text", False,
        ("region", "store", "location", "country", "market"),
    ),
    FieldSpec(
        "quantity", "Quantity", "integer", True,
        ("quantity", "qty", "units", "units_sold", "quantity_sold"),
        min_value=1, max_value=MAX_QUANTITY,
    ),
    FieldSpec(
        "unit_price", "Unit price", "decimal", True,
        ("unit_price", "price", "sale_price", "selling_price", "price_per_unit"),
        min_value=0, max_value=MAX_AMOUNT,
    ),
    FieldSpec(
        "unit_cost", "Unit cost", "decimal", True,
        ("unit_cost", "cost", "cost_price", "purchase_price", "cost_per_unit"),
        min_value=0, max_value=MAX_AMOUNT,
    ),
)

FIELDS_BY_NAME: dict[str, FieldSpec] = {spec.name: spec for spec in FIELDS}
REQUIRED_FIELDS: tuple[str, ...] = tuple(spec.name for spec in FIELDS if spec.required)


def normalize_header(name: str) -> str:
    """'Unit Price (EUR)' -> 'unit_price_eur'. Used only for matching aliases."""
    return re.sub(r"[^a-z0-9]+", "_", name.strip().lower()).strip("_")
