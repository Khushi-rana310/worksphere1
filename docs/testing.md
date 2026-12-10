# Testing

## How to run

Run from the repository root unless noted otherwise:

| Scope | Command |
| --- | --- |
| API unit/integration tests | `pnpm --filter api test` |
| Web unit tests | `pnpm --filter web test` |
| Analytics tests | `python -m pytest` (from `services/analytics`) |
| Web end-to-end tests | `pnpm --filter web e2e` |
| API coverage | `pnpm --filter api test:coverage` |
| Analytics coverage | `python -m pytest --cov` (from `services/analytics`) |

The e2e suite starts the API and web dev servers, uses the seeded database, and writes the HTML report to `apps/web/playwright-report/`.

## Risk coverage

| Risk | Covering tests |
| --- | --- |
| Tenant isolation | `apps/api/src/__tests__/auth.test.ts`, `apps/api/src/__tests__/stage4b.test.ts`, `apps/web/e2e/tenant.spec.ts` |
| Concurrent edits | `apps/api/src/__tests__/stage5.test.ts`, `apps/web/e2e/conflict.spec.ts` |
| Role permissions | `apps/api/src/__tests__/auth.test.ts`, `apps/api/src/__tests__/stage4b.test.ts`, `apps/web/e2e/roles.spec.ts` |
| Auth and refresh rotation | `apps/api/src/__tests__/auth.test.ts`, `apps/web/e2e/auth.spec.ts` |
| Job retries and idempotency | `apps/api/src/__tests__/stage5.test.ts` |
| Analytics failure behavior | `apps/api/src/__tests__/analytics.test.ts`, `services/analytics/tests/test_service.py` |
| API docs validity | `apps/api/src/__tests__/openapi.test.ts` |
| UI conflict handling | `apps/web/src/components/__tests__/task-form.test.tsx`, `apps/web/e2e/conflict.spec.ts` |

## Not covered

Webhooks, attachments, and email are not implemented. E2e tests are run locally only and are NOT part of CI. The analytics service is a test double in the Node tests.
