import pytest


TEST_ANALYTICS_API_KEY = "test-analytics-api-key-" + "x" * 16


@pytest.fixture(autouse=True)
def analytics_api_key(monkeypatch):
    monkeypatch.setenv("ANALYTICS_API_KEY", TEST_ANALYTICS_API_KEY)
    return TEST_ANALYTICS_API_KEY

