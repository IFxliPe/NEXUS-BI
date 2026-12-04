import csv
import io
import json
from decimal import ROUND_HALF_UP, Decimal

from fastapi.testclient import TestClient

from tests.test_datasets_api import SAMPLE, assert_error

URL = "/api/v1/datasets/analyze"
HEADER = "order_id,order_date,category,quantity,unit_price,unit_cost"
DATA = (
    HEADER + "\nA1,2025-01-05,Home,2,10.00,6.00\nA2,2025-02-01,Garden,1,4.00,1.00\n"
).encode()


def analyze(client: TestClient, content: bytes, name: str = "data.csv", **data: str):
    return client.post(URL, files={"file": (name, content, "text/csv")}, data=data or None)


def test_sample_totals_match_an_independent_calculation(client: TestClient) -> None:
    response = analyze(client, SAMPLE.read_bytes(), SAMPLE.name)

    assert response.status_code == 200
    body = response.json()
    rows = list(csv.DictReader(io.StringIO(SAMPLE.read_text(encoding="utf-8-sig"))))
    revenue = sum(int(r["quantity"]) * Decimal(r["unit_price"]) for r in rows)
    cost = sum(int(r["quantity"]) * Decimal(r["unit_cost"]) for r in rows)
    cents = Decimal("0.01")
    assert body["rows"] == {"total": len(rows), "valid": len(rows), "excluded": 0, "used": len(rows)}
    assert body["summary"]["revenue"] == str(revenue.quantize(cents, ROUND_HALF_UP))
    assert body["summary"]["cost"] == str(cost.quantize(cents, ROUND_HALF_UP))
    assert body["summary"]["gross_profit"] == str((revenue - cost).quantize(cents, ROUND_HALF_UP))
    assert body["summary"]["orders"] == len({r["order_id"] for r in rows})
    assert sum(g["lines"] for g in body["by_category"]) == len(rows)
    assert sum(g["lines"] for g in body["by_month"]) == len(rows)


def test_money_is_sent_as_strings(client: TestClient) -> None:
    body = analyze(client, DATA).json()

    assert body["summary"] == {
        "revenue": "24.00", "cost": "13.00", "gross_profit": "11.00", "gross_margin": "0.4583",
        "orders": 2, "lines": 2, "units": 3,
    }


def test_filters_are_applied(client: TestClient) -> None:
    body = analyze(
        client, DATA, date_from="2025-02-01", date_to="2025-02-28", categories=json.dumps(["Garden"]),
    ).json()

    assert body["filters"] == {"date_from": "2025-02-01", "date_to": "2025-02-28", "categories": ["Garden"]}
    assert body["summary"]["revenue"] == "4.00"
    assert body["rows"]["used"] == 1


def test_manual_mapping_is_used(client: TestClient) -> None:
    content = b"ref,day,group,n,p,c\nA1,2025-01-05,Home,1,3,1\n"
    mapping = {
        "order_id": "ref", "order_date": "day", "category": "group",
        "quantity": "n", "unit_price": "p", "unit_cost": "c",
    }
    response = analyze(client, content, mapping=json.dumps(mapping))

    assert response.status_code == 200
    assert response.json()["summary"]["gross_profit"] == "2.00"


def test_incomplete_mapping_is_rejected(client: TestClient) -> None:
    assert_error(analyze(client, b"a,b\n1,2\n"), 422, "mapping_incomplete")


def test_invalid_filters_are_rejected(client: TestClient) -> None:
    assert_error(analyze(client, DATA, date_from="20250101"), 422, "invalid_filter")
    assert_error(analyze(client, DATA, date_from="2025-02-30"), 422, "invalid_filter")
    assert_error(analyze(client, DATA, categories="Home"), 422, "invalid_filter")
    assert_error(analyze(client, DATA, categories=json.dumps([1])), 422, "invalid_filter")
    assert_error(
        analyze(client, DATA, date_from="2025-03-01", date_to="2025-01-01"), 422, "invalid_filter",
    )


def test_upload_rules_are_shared_with_validation(client: TestClient) -> None:
    assert_error(analyze(client, DATA, name="data.xlsx"), 415, "unsupported_file_type")
    assert_error(analyze(client, b""), 422, "empty_file")


def test_analyze_returns_insights(client: TestClient) -> None:
    body = analyze(client, DATA).json()

    # January 20.00 -> February 4.00: an 80 % drop, February has 1 row.
    month = [i for i in body["insights"] if i["rule"] == "month_change"]
    assert month == [{
        "rule": "month_change", "severity": "alert", "dimension": "month", "subject": "2025-02",
        "values": {
            "revenue": "4.00", "gross_margin": "0.7500", "change": "-0.8000", "lines": "1",
            "first_date": "2025-01-05", "last_date": "2025-02-01",
        },
        "baseline": {"month": "2025-01", "revenue": "20.00", "gross_margin": "0.4000"},
        "threshold": "0.10",
        "limitations": ["partial_month", "few_rows"],
    }]


def test_analyze_no_rows_no_insights(client: TestClient) -> None:
    body = analyze(client, DATA, date_from="2026-01-01").json()

    assert body["rows"]["used"] == 0
    assert body["insights"] == []
