from collections import defaultdict
from datetime import datetime, timezone
from typing import Iterable

from .models import TaskFields


class MetricsAccumulator:
    """Compute all task metrics in one pass while retaining only aggregates."""

    def __init__(self) -> None:
        self.assignees: dict[str, dict[str, int]] = defaultdict(lambda: {"open": 0, "done": 0, "overdue": 0})
        self.projects: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "done": 0})
        self.cycle_count = 0
        self.cycle_total_hours = 0.0
        self.cycle_buckets = {"0-24": 0, "24-72": 0, "72+": 0}
        self.delivery: dict[str, int] = defaultdict(int)
        self.total = 0
        self.done = 0
        self.overdue = 0

    @staticmethod
    def _utc(value: datetime) -> datetime:
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)

    def add(self, task: TaskFields, now: datetime) -> None:
        self.total += 1
        assignee = task.assigneeId or "unassigned"
        is_done = task.status == "DONE"
        self.assignees[assignee]["done" if is_done else "open"] += 1
        is_overdue = not is_done and task.dueDate is not None and self._utc(task.dueDate) < self._utc(now)
        if is_overdue:
            self.assignees[assignee]["overdue"] += 1
            self.overdue += 1
        if getattr(task, "projectId", None):
            project = task.projectId
            self.projects[project]["total"] += 1
            self.projects[project]["done"] += is_done
        if is_done:
            self.done += 1
        if task.completedAt is not None:
            hours = (self._utc(task.completedAt) - self._utc(task.createdAt)).total_seconds() / 3600
            self.cycle_count += 1
            self.cycle_total_hours += hours
            self.cycle_buckets["0-24" if hours < 24 else "24-72" if hours < 72 else "72+"] += 1
            week = self._utc(task.completedAt).date().isocalendar()
            self.delivery[f"{week.year}-W{week.week:02d}"] += 1

    @property
    def average_hours(self) -> float | None:
        return self.cycle_total_hours / self.cycle_count if self.cycle_count else None

    def summary(self) -> dict:
        return {
            "tasks_per_assignee": {key: self.assignees[key] for key in sorted(self.assignees)},
            "completion_rate_per_project": {
                key: values["done"] / values["total"] if values["total"] else 0.0
                for key, values in sorted(self.projects.items())
            },
            "cycle_time": {"completed_tasks": self.cycle_count, "average_hours": self.average_hours},
            "overdue_count": self.overdue,
            "delivery": dict(sorted(self.delivery.items())),
            "cycle_buckets": dict(self.cycle_buckets),
            "total": self.total,
            "done": self.done,
        }


def calculate_metrics(tasks: Iterable[TaskFields], now: datetime) -> dict:
    accumulator = MetricsAccumulator()
    for task in tasks:
        accumulator.add(task, now)
    return accumulator.summary()
