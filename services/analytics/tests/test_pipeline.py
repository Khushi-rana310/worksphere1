import csv
import json
import tracemalloc
from datetime import datetime, timezone
from pathlib import Path

import pytest

from worksphere_analytics.pipeline import InputError, run_pipeline

NOW = datetime(2026, 2, 1, tzinfo=timezone.utc)
FIELDS = ["taskId", "projectId", "assigneeId", "status", "createdAt", "completedAt", "dueDate"]


def row(task="t1", project="p1", assignee="a1", status="TODO", created="2026-01-01T00:00:00+00:00", completed="", due="2026-01-31T00:00:00+00:00"):
    return dict(zip(FIELDS, [task, project, assignee, status, created, completed, due]))


def write_csv(path: Path, rows):
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)


def write_jsonl(path: Path, rows):
    path.write_text("\n".join(json.dumps(item) for item in rows) + "\n", encoding="utf-8")


def test_metrics_and_invalid_rows(tmp_path):
    rows = [
        row("t1", "p1", "a1", "TODO", due="2026-01-31T00:00:00+00:00"),
        row("t2", "p1", "a1", "DONE", completed="2026-01-01T06:00:00+00:00"),
        row("t3", "p2", "", "IN_PROGRESS", due="2026-01-01T00:00:00+00:00"),
        row("t4", "p2", "a2", "DONE", created="2026-01-02T00:00:00+00:00", completed="2026-01-01T00:00:00+00:00"),
        row("", "p2", "a2"),
        row("t6", "p2", "a2", "BAD"),
        row("t7", "p2", "a2", created="not-a-date"),
    ]
    source = tmp_path / "tasks.csv"
    write_csv(source, rows)
    summary = run_pipeline(source, tmp_path / "out", NOW)
    assert summary["rows_read"] == 7
    assert summary["valid_rows"] == 3
    assert summary["rejected_rows"] == 4
    assert summary["tasks_per_assignee"] == {
        "a1": {"open": 1, "done": 1, "overdue": 1},
        "unassigned": {"open": 1, "done": 0, "overdue": 1},
    }
    assert summary["completion_rate_per_project"] == {"p1": 0.5, "p2": 0.0}
    assert summary["cycle_time"]["average_hours"] == 6.0
    assert len((tmp_path / "out" / "rejects.csv").read_text().splitlines()) == 5


def test_csv_and_jsonl_match(tmp_path):
    rows = [row("t1", "p1", "a1"), row("t2", "p1", "a2", "DONE", completed="2026-01-01T02:00:00+00:00")]
    csv_path, jsonl_path = tmp_path / "a.csv", tmp_path / "a.jsonl"
    write_csv(csv_path, rows)
    write_jsonl(jsonl_path, rows)
    csv_summary = run_pipeline(csv_path, tmp_path / "csv-out", NOW)
    jsonl_summary = run_pipeline(jsonl_path, tmp_path / "jsonl-out", NOW)
    for summary in (csv_summary, jsonl_summary):
        summary.pop("files")
    assert csv_summary == jsonl_summary
    assert (tmp_path / "csv-out" / "overdue.csv").read_text() == (tmp_path / "jsonl-out" / "overdue.csv").read_text()


def test_overdue_matches_expected(tmp_path):
    source = tmp_path / "tasks.csv"
    write_csv(source, [row("t1"), row("t2", status="DONE", completed="2026-01-01T01:00:00+00:00")])
    run_pipeline(source, tmp_path / "out", NOW)
    assert (tmp_path / "out" / "overdue.csv").read_text() == (
        "taskId,projectId,assigneeId,status,dueDate\n"
        "t1,p1,a1,TODO,2026-01-31T00:00:00+00:00\n"
    )


@pytest.mark.parametrize("name,contents,message", [
    ("empty.csv", "", "input file is empty"),
    ("bad.csv", "taskId,projectId\nt1,p1\n", "missing required column"),
    ("bad.txt", "data", "unsupported input extension"),
])
def test_fatal_input_errors(tmp_path, name, contents, message):
    source = tmp_path / name
    source.write_text(contents, encoding="utf-8")
    with pytest.raises(InputError, match=message):
        run_pipeline(source, tmp_path / "out", NOW)


def test_streaming_memory_for_50000_rows(tmp_path):
    source = tmp_path / "large.csv"
    with source.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        for index in range(50_000):
            writer.writerow(row(f"t{index}", f"p{index % 100}", f"a{index % 100}"))
    tracemalloc.start()
    summary = run_pipeline(source, tmp_path / "out", NOW)
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    assert summary["valid_rows"] == 50_000
    # 32 MiB leaves margin for the interpreter while rejecting row-sized accumulation.
    assert peak < 32 * 1024 * 1024

