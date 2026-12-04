"""Dataset upload, validation and analysis.

The upload is processed in memory and discarded: nothing is stored yet
(persistence is Milestone 8). To change the column mapping or the filters,
the client sends the same file again with the matching form fields.
The export endpoint runs the same analysis and returns it as a CSV report.
"""

import json
import re
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import PurePath
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.schemas.datasets import DatasetValidationResponse
from app.schemas.errors import ErrorResponse
from app.schemas.metrics import AnalysisFilters, DatasetAnalysisResponse
from app.services.csv_validation import UploadLimits, validate_dataset
from app.services.metrics import analyze_dataset
from app.services.report import build_summary_csv, report_filename

router = APIRouter(tags=["datasets"])

# Browsers and operating systems label CSV files inconsistently
# (Excel on Windows sends application/vnd.ms-excel), so the extension and the
# content checks in the service are what really decide.
ALLOWED_PART_TYPES = {
    "",
    "text/csv",
    "application/csv",
    "text/plain",
    "application/vnd.ms-excel",
    "application/octet-stream",
}
# Room for the multipart boundaries and the small "mapping" field.
FORM_OVERHEAD_BYTES = 64 * 1024
MAX_FILENAME_LENGTH = 255
MAX_FILTER_CATEGORIES = 200
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
FORM_FIELDS = ("mapping", "date_from", "date_to", "categories")

_ERRORS = {status: {"model": ErrorResponse} for status in (400, 413, 415, 422)}


def _parse_mapping(value: str) -> dict[str, str | None]:
    try:
        data = json.loads(value)
    except json.JSONDecodeError:
        raise AppError(422, "invalid_mapping", "The mapping is not valid JSON.") from None
    if not isinstance(data, dict) or not all(
        isinstance(k, str) and (v is None or isinstance(v, str)) for k, v in data.items()
    ):
        raise AppError(
            422, "invalid_mapping",
            "The mapping must be an object of field name to column name (or null).",
        )
    return data


def _parse_date(name: str, value: str | None) -> date | None:
    if not value:
        return None
    try:
        if not _DATE_RE.match(value):
            raise ValueError
        return date.fromisoformat(value)
    except ValueError:
        raise AppError(422, "invalid_filter", f"{name} must be a date in YYYY-MM-DD format.") from None


def _parse_categories(value: str | None) -> list[str]:
    if not value:
        return []
    try:
        data = json.loads(value)
    except json.JSONDecodeError:
        raise AppError(422, "invalid_filter", "categories is not valid JSON.") from None
    if not isinstance(data, list) or not all(isinstance(item, str) for item in data):
        raise AppError(422, "invalid_filter", "categories must be a list of category names.")
    if len(data) > MAX_FILTER_CATEGORIES:
        raise AppError(422, "invalid_filter", f"Select at most {MAX_FILTER_CATEGORIES} categories.")
    return sorted({item.strip() for item in data if item.strip()})


@dataclass(frozen=True)
class _Upload:
    raw: bytes
    filename: str
    fields: dict[str, str]


async def _read_upload(request: Request, settings: Settings) -> _Upload:
    """Read the multipart form: one CSV file plus the small text fields."""
    if not request.headers.get("content-type", "").startswith("multipart/form-data"):
        raise AppError(
            415, "unsupported_media_type",
            "Send the file as multipart/form-data in a field named 'file'.",
        )
    declared = request.headers.get("content-length", "")
    too_large = AppError(
        413, "file_too_large",
        f"The file is larger than the {settings.upload_max_bytes // (1024 * 1024)} MB limit.",
    )
    # Reject early, before reading the body, when the size is declared.
    if declared.isdigit() and int(declared) > settings.upload_max_bytes + FORM_OVERHEAD_BYTES:
        raise too_large

    async with request.form(
        max_files=1, max_fields=len(FORM_FIELDS), max_part_size=FORM_OVERHEAD_BYTES,
    ) as form:
        upload = form.get("file")
        if not isinstance(upload, UploadFile):
            raise AppError(422, "missing_file", "No file was sent. Choose a CSV file to upload.")
        filename = PurePath(upload.filename or "").name[:MAX_FILENAME_LENGTH]
        if not filename.lower().endswith(".csv"):
            raise AppError(
                415, "unsupported_file_type",
                "Only .csv files are supported. In Excel, use 'Save as' and choose 'CSV UTF-8'.",
            )
        part_type = (upload.content_type or "").split(";")[0].strip().lower()
        if part_type not in ALLOWED_PART_TYPES:
            raise AppError(415, "unsupported_file_type", "The file is not a CSV text file.")

        raw = await upload.read(settings.upload_max_bytes + 1)
        if len(raw) > settings.upload_max_bytes:
            raise too_large

        fields = {name: value for name in FORM_FIELDS if isinstance(value := form.get(name), str)}
    return _Upload(raw=raw, filename=filename, fields=fields)


def _limits(settings: Settings) -> UploadLimits:
    return UploadLimits(
        max_bytes=settings.upload_max_bytes,
        max_rows=settings.upload_max_rows,
        max_columns=settings.upload_max_columns,
    )


def _mapping(upload: _Upload) -> dict[str, str | None] | None:
    value = upload.fields.get("mapping")
    return _parse_mapping(value) if value is not None else None


def _filters(upload: _Upload) -> AnalysisFilters:
    return AnalysisFilters(
        date_from=_parse_date("date_from", upload.fields.get("date_from")),
        date_to=_parse_date("date_to", upload.fields.get("date_to")),
        categories=_parse_categories(upload.fields.get("categories")),
    )


@router.post(
    "/datasets/validate",
    response_model=DatasetValidationResponse,
    responses=_ERRORS,
    summary="Validate a CSV file and report its quality",
)
async def validate_upload(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> DatasetValidationResponse:
    upload = await _read_upload(request, settings)
    # Parsing is CPU work; keep it off the event loop.
    return await run_in_threadpool(
        validate_dataset, upload.raw, upload.filename, _limits(settings), _mapping(upload),
    )


@router.post(
    "/datasets/analyze",
    response_model=DatasetAnalysisResponse,
    responses=_ERRORS,
    summary="Compute revenue, cost, gross profit and gross margin for a CSV file",
)
async def analyze_upload(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> DatasetAnalysisResponse:
    upload = await _read_upload(request, settings)
    return await run_in_threadpool(
        analyze_dataset, upload.raw, _limits(settings), _mapping(upload), _filters(upload),
    )


@router.post(
    "/datasets/export",
    response_class=Response,
    responses={200: {"content": {"text/csv": {}}}, **_ERRORS},
    summary="Download the filtered analysis as a CSV summary report",
)
async def export_summary(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    upload = await _read_upload(request, settings)
    analysis = await run_in_threadpool(
        analyze_dataset, upload.raw, _limits(settings), _mapping(upload), _filters(upload),
    )
    content = build_summary_csv(analysis, upload.filename, datetime.now(UTC))
    return Response(
        content,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{report_filename(upload.filename)}"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
