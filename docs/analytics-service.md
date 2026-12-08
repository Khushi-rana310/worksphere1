# Analytics service

The FastAPI service in `services/analytics` owns computation only. Express owns authentication, tenant authorization, and database access: it verifies the project belongs to the caller's organization, selects at most the newest 5,000 tasks, and sends only task IDs, assignees, status, timestamps, and due dates. The service never connects to the database.

Protected analytics endpoints require `X-API-Key`, compared with `hmac.compare_digest` against `ANALYTICS_API_KEY` (minimum 32 characters). `/health` and `/ready` are public. Express uses `ANALYTICS_URL` and forwards a request ID without logging authorization headers or API keys.

Each analytics request has a three-second timeout. Express retries one network failure, timeout, or 5xx response because the computations are pure and safe to repeat. It never retries 4xx responses. Service unavailability, timeout, or two 5xx responses return a safe 503 error; a service 4xx becomes a safe 502. The service returns the standard `{ error: { code, message, requestId } }` shape for validation, authentication, and server errors.

Project-health risk is `HIGH` when completion is below 50% or overdue tasks exceed five, `MEDIUM` when completion is below 80% or any task is overdue, and `LOW` otherwise.

There is no `docker-compose.prod.yml` in this repository, so no production Compose service was added. The real FastAPI service is verified by its own pytest suite and manual startup; Node tests use a clearly named local HTTP test double for resilience and payload-boundary checks.

