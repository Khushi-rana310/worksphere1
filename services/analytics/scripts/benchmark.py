import csv
import sys
import time
import tracemalloc
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "src"))
from worksphere_analytics.pipeline import run_pipeline


def main() -> None:
    root = Path(__file__).parents[1]
    bench_dir = root / "bench_data"
    bench_dir.mkdir(exist_ok=True)
    input_path = bench_dir / "tasks_500k.csv"
    out_dir = bench_dir / "out"
    row_count = 500_000
    with input_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["taskId", "projectId", "assigneeId", "status", "createdAt", "completedAt", "dueDate"])
        for index in range(row_count):
            created = f"2026-01-{(index % 28) + 1:02d}T00:00:00+00:00"
            done = index % 3 == 0
            writer.writerow([f"t{index}", f"p{index % 100}", f"a{index % 1000}", "DONE" if done else "IN_PROGRESS", created, f"2026-01-{(index % 28) + 2:02d}T00:00:00+00:00" if done else "", "2026-02-01T00:00:00+00:00"])
    now = datetime(2026, 12, 1, tzinfo=timezone.utc)
    tracemalloc.start()
    started = time.perf_counter()
    summary = run_pipeline(input_path, out_dir, now, "csv")
    elapsed = time.perf_counter() - started
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    print(f"rows: {summary['rows_read']}")
    print(f"runtime_seconds: {elapsed:.3f}")
    print(f"rows_per_second: {summary['rows_read'] / elapsed:.1f}")
    print(f"peak_memory_mb: {peak / 1024 / 1024:.2f}")


if __name__ == "__main__":
    main()

