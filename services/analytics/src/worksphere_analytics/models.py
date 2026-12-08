from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator


class TaskFields(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    taskId: str
    assigneeId: str | None = None
    status: Literal["TODO", "IN_PROGRESS", "DONE"]
    createdAt: datetime
    completedAt: datetime | None = None
    dueDate: datetime | None = None

    @field_validator("taskId")
    @classmethod
    def non_empty_identifier(cls, value: str) -> str:
        if not value:
            raise ValueError("must not be empty")
        return value

    @field_validator("assigneeId", "completedAt", "dueDate", mode="before")
    @classmethod
    def empty_optional_values_are_none(cls, value):
        return None if value == "" else value


class TaskActivity(TaskFields):
    projectId: str

    @field_validator("projectId")
    @classmethod
    def non_empty_project_identifier(cls, value: str) -> str:
        if not value:
            raise ValueError("must not be empty")
        return value

