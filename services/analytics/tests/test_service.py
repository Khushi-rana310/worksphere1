import os
import subprocess
import sys
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from worksphere_analytics.service.main import app
NOW = "2026-02-01T00:00:00+00:00"


def task(task_id="t1", assignee="a1", status="TODO", completed=None, due="2026-01-01T00:00:00+00:00"):
    return {
        "taskId": task_id,
        "assigneeId": assignee,
        "status": status,
        "createdAt": "2026-01-01T00:00:00+00:00",
        "completedAt": completed,
        "dueDate": due,
    }


def client():
    return TestClient(app)


def payload(tasks=None):
    return {"now": NOW, "tasks": tasks or [task(), task("t2", "a2", "DONE", "2026-01-01T06:00:00+00:00", None)]}


def test_public_health_and_ready():
    with client() as http:
        assert http.get("/health").json() == {"status": "ok"}
        assert http.get("/ready").json() == {"status": "ready"}


def test_openapi_metadata_and_api_key_security():
    document = app.openapi()
    assert document["info"]["title"] == "WorkSphere Analytics API"
    assert {tag["name"] for tag in document["tags"]} >= {"health", "analytics"}
    assert "X-API-Key" in document["components"]["securitySchemes"]


def test_all_endpoint_success(analytics_api_key):
    with client() as http:
        headers = {"X-API-Key": analytics_api_key}
        assert http.post("/v1/analytics/project-health", json=payload(), headers=headers).status_code == 200
        assert http.post("/v1/analytics/workload", json=payload(), headers=headers).status_code == 200
        assert http.post("/v1/analytics/cycle-time", json=payload(), headers=headers).status_code == 200
        assert http.post("/v1/analytics/delivery", json=payload(), headers=headers).status_code == 200


def test_auth_and_validation_errors_are_standard_and_safe(analytics_api_key):
    with client() as http:
        missing = http.post("/v1/analytics/workload", json=payload())
        wrong = http.post("/v1/analytics/workload", json=payload(), headers={"X-API-Key": "b" * 32})
        invalid = http.post("/v1/analytics/workload", json={"tasks": [{"taskId": "x"}]}, headers={"X-API-Key": analytics_api_key})
        for response in (missing, wrong):
            assert response.status_code == 401
            assert response.json()["error"]["message"] == "Unauthorized"
        assert invalid.status_code == 422
        assert invalid.json()["error"]["code"] == "VALIDATION_ERROR"
        assert "Traceback" not in invalid.text


def test_maximum_task_count(analytics_api_key):
    with client() as http:
        response = http.post("/v1/analytics/workload", json=payload([task(str(index)) for index in range(5001)]), headers={"X-API-Key": analytics_api_key})
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_service_refuses_to_start_without_api_key():
    environment = os.environ.copy()
    environment.pop("ANALYTICS_API_KEY", None)
    result = subprocess.run(
        [
            sys.executable,
            "-c",
            "from fastapi.testclient import TestClient; from worksphere_analytics.service.main import app; "
            "TestClient(app).__enter__()",
        ],
        env=environment,
        capture_output=True,
        text=True,
    )
    assert result.returncode != 0
    assert "ANALYTICS_API_KEY" in result.stderr

