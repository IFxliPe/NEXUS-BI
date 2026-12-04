from typing import Literal

from pydantic import BaseModel

DatasetStatus = Literal["valid", "has_errors", "needs_mapping"]
IssueSeverity = Literal["error", "warning"]
ColumnType = Literal["empty", "integer", "decimal", "date", "text"]


class FileInfo(BaseModel):
    name: str
    size_bytes: int
    encoding: Literal["utf-8", "windows-1252"]
    delimiter: Literal[",", ";", "\t"]


class FieldInfo(BaseModel):
    name: str
    label: str
    kind: Literal["text", "date", "integer", "decimal"]
    required: bool


class RowIssue(BaseModel):
    row: int  # 1 = first data row (the header is not counted)
    line: int  # line in the file where the row starts
    column: str | None
    field: str | None
    severity: IssueSeverity
    code: str
    message: str


class ColumnProfile(BaseModel):
    name: str
    mapped_field: str | None
    inferred_type: ColumnType
    non_empty: int
    missing: int
    distinct: int


class QualityReport(BaseModel):
    total_rows: int
    # Null while the required fields are not mapped: rows cannot be checked yet.
    valid_rows: int | None
    invalid_rows: int | None
    error_count: int
    warning_count: int
    blank_lines_skipped: int
    duplicate_rows: int
    distinct_order_ids: int | None
    columns: list[ColumnProfile]


class DatasetValidationResponse(BaseModel):
    status: DatasetStatus
    file: FileInfo
    fields: list[FieldInfo]
    columns: list[str]
    mapping: dict[str, str | None]
    mapping_source: Literal["detected", "manual"]
    missing_required: list[str]
    preview: list[list[str]]
    quality: QualityReport
    issues: list[RowIssue]
    issues_truncated: bool
    notices: list[str]
