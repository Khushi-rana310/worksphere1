# WorkSphere analytics

## Install and run

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
.venv\Scripts\python -m worksphere_analytics --input samples\tasks_small.csv --out-dir out --now 2026-02-01T00:00:00+00:00
```

The format is auto-detected from `.csv` or `.jsonl`; `--format csv|jsonl` may be supplied explicitly. Reports are written to `summary.json`, `overdue.csv`, and `rejects.csv` in the output directory.

## Development

```powershell
.venv\Scripts\python -m pytest
.venv\Scripts\python scripts\benchmark.py
```

Each input row must contain `taskId`, `projectId`, `assigneeId`, `status`, `createdAt`, `completedAt`, and `dueDate`. Empty assignee, completion, and due dates are allowed. Dates are ISO 8601.

The pipeline uses CSV/JSONL iterators and validates one row at a time with Pydantic v2. It keeps only aggregate counters keyed by assignee and project, while overdue rows and rejects are written directly to disk. This keeps memory bounded by the number of groups rather than the number of input rows and makes the explicit `--now` value deterministic.

