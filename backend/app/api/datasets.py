"""Dataset upload and validation.

The upload is validated in memory and discarded: nothing is stored yet
(persistence is Milestone 8). To change the column mapping, the client
sends the same file again with a "mapping" form field.
"""

import json
from pathlib import PurePath
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.schemas.datasets import DatasetValidationResponse
from app.schemas.errors import ErrorResponse
from app.services.csv_validation import UploadLimits, validate_dataset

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

    async with request.form(max_files=1, max_fields=1, max_part_size=FORM_OVERHEAD_BYTES) as form:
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

        mapping_field = form.get("mapping")
        manual_mapping = _parse_mapping(mapping_field) if isinstance(mapping_field, str) else None

    limits = UploadLimits(
        max_bytes=settings.upload_max_bytes,
        max_rows=settings.upload_max_rows,
        max_columns=settings.upload_max_columns,
    )
    # Parsing is CPU work; keep it off the event loop.
    return await run_in_threadpool(validate_dataset, raw, filename, limits, manual_mapping)
