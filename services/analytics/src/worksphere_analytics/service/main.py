import hmac
import json
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from fastapi import Depends, FastAPI, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, ConfigDict, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from ..metrics import calculate_metrics
from ..models import TaskFields

logger = logging.getLogger(__name__)
API_KEY_HEADER = APIKeyHeader(name="X-API-Key", scheme_name="X-API-Key", auto_error=False)
GENERIC_UNAUTHORIZED = "Unauthorized"


def _load_api_key() -> str:
    value = os.environ.get("ANALYTICS_API_KEY", "")
    if len(value) < 32:
        raise RuntimeError("ANALYTICS_API_KEY must be set and at least 32 characters long")
    return value


class AnalyticsTask(TaskFields):
    model_config = ConfigDict(extra="forbid")


class AnalyticsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    now: datetime | None = None
    tasks: list[AnalyticsTask] = Field(max_length=5000)


class ProjectHealthResponse(BaseModel):
    completion_rate: float
    overdue_count: int
    average_cycle_time_hours: float | None
    risk_level: Literal["LOW", "MEDIUM", "HIGH"]


class WorkloadItem(BaseModel):
    open: int
    overdue: int


class WorkloadResponse(BaseModel):
    assignees: dict[str, WorkloadItem]


class CycleTimeResponse(BaseModel):
    average_cycle_time_hours: float | None
    distribution_buckets: dict[str, int]


class DeliveryResponse(BaseModel):
    tasks_completed_per_iso_week: dict[str, int]


class ErrorBody(BaseModel):
    code: str
    message: str
    requestId: str


class ErrorResponse(BaseModel):
    error: ErrorBody


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.analytics_api_key = _load_api_key()
    yield


app = FastAPI(
    title="WorkSphere Analytics API",
    description="Tenant-safe task analytics used by the WorkSphere API. Requests require the X-API-Key header.",
    version="0.1.0",
    openapi_tags=[
        {"name": "health", "description": "Service liveness and readiness checks."},
        {"name": "analytics", "description": "Project task metrics and delivery analytics."},
    ],
    lifespan=lifespan,
)


def _request_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _error(request: Request, code: str, message: str) -> dict:
    return {"error": {"code": code, "message": message, "requestId": _request_id(request)}}


async def require_api_key(request: Request, api_key: str | None = Depends(API_KEY_HEADER)) -> None:
    if not api_key or not hmac.compare_digest(api_key, request.app.state.analytics_api_key):
        from fastapi import HTTPException
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=GENERIC_UNAUTHORIZED)


def _metrics(payload: AnalyticsRequest) -> dict:
    now = payload.now or datetime.now(timezone.utc)
    return calculate_metrics(payload.tasks, now)


def _risk(metrics: dict) -> Literal["LOW", "MEDIUM", "HIGH"]:
    # HIGH: completion below 50% or more than five overdue; MEDIUM: below 80% or any overdue.
    completion_rate = metrics["done"] / metrics["total"] if metrics["total"] else 1.0
    if completion_rate < 0.5 or metrics["overdue_count"] > 5:
        return "HIGH"
    if completion_rate < 0.8 or metrics["overdue_count"] > 0:
        return "MEDIUM"
    return "LOW"


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request_id = _request_id(request)
    response = await call_next(request)
    response.headers["X-Request-Id"] = request_id
    return response


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, _exc: RequestValidationError):
    return Response(
        content=json.dumps(_error(request, "VALIDATION_ERROR", "Validation failed")),
        status_code=422,
        media_type="application/json",
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    if exc.status_code == 401:
        return Response(content=json.dumps(_error(request, "UNAUTHORIZED", GENERIC_UNAUTHORIZED)), status_code=401, media_type="application/json")
    message = "Request failed" if exc.status_code >= 500 else str(exc.detail)
    code = "INTERNAL_SERVER_ERROR" if exc.status_code >= 500 else "HTTP_ERROR"
    return Response(content=json.dumps(_error(request, code, message)), status_code=exc.status_code, media_type="application/json")


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled analytics exception requestId=%s", _request_id(request), exc_info=exc)
    return Response(content=json.dumps(_error(request, "INTERNAL_SERVER_ERROR", "Internal server error")), status_code=500, media_type="application/json")


@app.get("/health", summary="Check service health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/ready", summary="Check service readiness", tags=["health"])
async def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/v1/analytics/project-health", response_model=ProjectHealthResponse, summary="Calculate project health", description="Calculate completion, overdue work, cycle time and risk for a project task set.", tags=["analytics"], dependencies=[Depends(require_api_key)], responses={401: {"model": ErrorResponse, "description": "Unauthorized"}, 422: {"model": ErrorResponse, "description": "Validation error"}})
async def project_health(payload: AnalyticsRequest) -> ProjectHealthResponse:
    metrics = _metrics(payload)
    total = metrics["total"]
    return ProjectHealthResponse(
        completion_rate=metrics["done"] / total if total else 0.0,
        overdue_count=metrics["overdue_count"],
        average_cycle_time_hours=metrics["cycle_time"]["average_hours"],
        risk_level=_risk(metrics),
    )


@app.post("/v1/analytics/workload", response_model=WorkloadResponse, summary="Calculate workload", description="Calculate open and overdue work grouped by assignee.", tags=["analytics"], dependencies=[Depends(require_api_key)], responses={401: {"model": ErrorResponse, "description": "Unauthorized"}, 422: {"model": ErrorResponse, "description": "Validation error"}})
async def workload(payload: AnalyticsRequest) -> WorkloadResponse:
    metrics = _metrics(payload)
    return WorkloadResponse(assignees={key: {"open": value["open"], "overdue": value["overdue"]} for key, value in metrics["tasks_per_assignee"].items()})


@app.post("/v1/analytics/cycle-time", response_model=CycleTimeResponse, summary="Calculate cycle time", description="Calculate average cycle time and its distribution buckets.", tags=["analytics"], dependencies=[Depends(require_api_key)], responses={401: {"model": ErrorResponse, "description": "Unauthorized"}, 422: {"model": ErrorResponse, "description": "Validation error"}})
async def cycle_time(payload: AnalyticsRequest) -> CycleTimeResponse:
    metrics = _metrics(payload)
    return CycleTimeResponse(average_cycle_time_hours=metrics["cycle_time"]["average_hours"], distribution_buckets=metrics["cycle_buckets"])


@app.post("/v1/analytics/delivery", response_model=DeliveryResponse, summary="Calculate delivery", description="Calculate completed tasks per ISO week.", tags=["analytics"], dependencies=[Depends(require_api_key)], responses={401: {"model": ErrorResponse, "description": "Unauthorized"}, 422: {"model": ErrorResponse, "description": "Validation error"}})
async def delivery(payload: AnalyticsRequest) -> DeliveryResponse:
    return DeliveryResponse(tasks_completed_per_iso_week=_metrics(payload)["delivery"])

