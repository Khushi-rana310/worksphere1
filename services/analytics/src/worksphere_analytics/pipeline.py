import csv
import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, TextIO

from pydantic import ValidationError

from .models import TaskActivity

REQUIRED_FIELDS = {"taskId", "projectId", "assigneeId", "status", "createdAt", "completedAt", "dueDate"}


class InputError(ValueError):
    """A fatal input or configuration error."""


def _read_rows(handle: TextIO, fmt: str) -> Iterator[tuple[int, str, dict]]:
    if fmt == "csv":
        reader = csv.DictReader(handle)
        if reader.fieldnames is None:
            raise InputError("input file is empty")
        missing = REQUIRED_FIELDS - set(reader.fieldnames)
        if missing:
            raise InputError(f"missing required column(s): {', '.join(sorted(missing))}")
        for line_number, row in enumerate(reader, start=2):
            original = ",".join("" if value is None else value for value in row.values())
            yield line_number, original, row
    else:
        saw_row = False
        for line_number, original in enumerate(handle, start=1):
            saw_row = True
            text = original.rstrip("\r\n")
            try:
                row = json.loads(text)
            except json.JSONDecodeError as exc:
                yield line_number, text, {"__parse_error__": str(exc)}
                continue
            if not isinstance(row, dict):
                yield line_number, text, {"__parse_error__": "JSON value must be an object"}
                continue
            yield line_number, text, row
        if not saw_row:
            raise InputError("input file is empty")


def _reason(exc: Exception) -> str:
    if isinstance(exc, ValidationError):
        return "; ".join(error.get("msg", "invalid value") for error in exc.errors())
    return str(exc)


def _format_dt(value: datetime | None) -> str:
    return "" if value is None else value.isoformat()


def _as_utc(value: datetime) -> datetime:
    """Make naive and timezone-aware ISO timestamps safely comparable."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def run_pipeline(input_path: str | Path, out_dir: str | Path, now: datetime, fmt: str | None = None) -> dict:
    input_path = Path(input_path)
    out_dir = Path(out_dir)
    if not input_path.exists() or not input_path.is_file():
        raise InputError(f"input file does not exist: {input_path}")
    suffix = input_path.suffix.lower()
    extension_format = {".csv": "csv", ".jsonl": "jsonl"}.get(suffix)
    if extension_format is None:
        raise InputError(f"unsupported input extension: {suffix or '(none)'}; use .csv or .jsonl")
    if fmt is not None and fmt != extension_format:
        raise InputError(f"--format {fmt} does not match input extension {suffix}")
    fmt = extension_format
    out_dir.mkdir(parents=True, exist_ok=True)
    rejects_path = out_dir / "rejects.csv"
    overdue_path = out_dir / "overdue.csv"
    summary_path = out_dir / "summary.json"

    assignees: dict[str, dict[str, int]] = defaultdict(lambda: {"open": 0, "done": 0, "overdue": 0})
    projects: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "done": 0})
    cycle_count = 0
    cycle_total_hours = 0.0
    rows_read = valid_rows = rejected_rows = 0

    with input_path.open("r", encoding="utf-8", newline="") as source, \
            rejects_path.open("w", encoding="utf-8", newline="") as rejects, \
            overdue_path.open("w", encoding="utf-8", newline="") as overdue:
        reject_writer = csv.writer(rejects)
        reject_writer.writerow(["line_number", "reason", "original_text"])
        overdue_writer = csv.writer(overdue)
        overdue_writer.writerow(["taskId", "projectId", "assigneeId", "status", "dueDate"])
        try:
            rows = _read_rows(source, fmt)
            for line_number, original, raw in rows:
                rows_read += 1
                if "__parse_error__" in raw:
                    rejected_rows += 1
                    reject_writer.writerow([line_number, raw["__parse_error__"], original])
                    continue
                try:
                    task = TaskActivity.model_validate(raw)
                    if task.completedAt is not None and _as_utc(task.completedAt) < _as_utc(task.createdAt):
                        raise ValueError("completedAt is before createdAt")
                except (ValidationError, ValueError) as exc:
                    rejected_rows += 1
                    reject_writer.writerow([line_number, _reason(exc), original])
                    continue
                valid_rows += 1
                assignee = task.assigneeId or "unassigned"
                assignees[assignee]["done" if task.status == "DONE" else "open"] += 1
                projects[task.projectId]["total"] += 1
                projects[task.projectId]["done"] += task.status == "DONE"
                if task.completedAt is not None:
                    cycle_count += 1
                    cycle_total_hours += (_as_utc(task.completedAt) - _as_utc(task.createdAt)).total_seconds() / 3600
                is_overdue = task.status != "DONE" and task.dueDate is not None and _as_utc(task.dueDate) < _as_utc(now)
                if is_overdue:
                    assignees[assignee]["overdue"] += 1
                    overdue_writer.writerow([task.taskId, task.projectId, task.assigneeId or "", task.status, _format_dt(task.dueDate)])
        except InputError:
            raise

    summary = {
        "rows_read": rows_read,
        "valid_rows": valid_rows,
        "rejected_rows": rejected_rows,
        "reference_time": now.isoformat(),
        "tasks_per_assignee": {key: assignees[key] for key in sorted(assignees)},
        "completion_rate_per_project": {
            key: (values["done"] / values["total"] if values["total"] else 0.0)
            for key, values in sorted(projects.items())
        },
        "cycle_time": {
            "completed_tasks": cycle_count,
            "average_hours": cycle_total_hours / cycle_count if cycle_count else None,
        },
        "files": {"summary": str(summary_path), "overdue": str(overdue_path), "rejects": str(rejects_path)},
    }
    summary_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return summary

