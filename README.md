# WorkSphere

WorkSphere is a multi-tenant project and task management application. The repository contains a Next.js web client, an Express/Prisma API, a FastAPI analytics service, a Redis/BullMQ worker, and Docker Compose deployment definitions.

> **Database requirement status: NOT IMPLEMENTED.** The stated required database is PostgreSQL. The code currently uses MySQL 8.4: Prisma declares `provider = "mysql"`, migration lock uses `mysql`, and Compose starts `mysql:8.4`. No PostgreSQL adapter, schema, migration, or deployment path is present. **Evaluator approval: PENDING**; no approval record was found in the repository.

This README describes repository contents. It does not assert that a deployment, test run, or evaluation has occurred. See [assessments](docs/assessments/) and [limitations](docs/limitations.md).

## Prerequisites

- Node.js 22 (Docker images use Node 22); pnpm 9.15.0 via Corepack.
- Python 3.11+ for the analytics CLI/tests; Docker uses Python 3.12.
- Docker Engine and Docker Compose for MySQL, Redis, Silo-compatible object storage, and the production-like stack.
- PowerShell examples below assume Windows. Commands can be adapted for other shells.

## Environment setup

Create a local environment file from the checked-in placeholders, then edit it locally. Never put real secrets in source control.

```powershell
Copy-Item .env.example .env
```

Set fresh local values for the passwords/secrets and keep the database URL consistent with the local MySQL service. `JWT_SECRET` and `ANALYTICS_API_KEY` must each be at least 32 characters; `SEED_PASSWORD` must be at least 8 characters. The API also requires `REDIS_URL`; analytics uses `ANALYTICS_URL` and `ANALYTICS_API_KEY`. The local example supplies web origin and S3-compatible storage settings.

API scripts load the repository root `.env` themselves. Do not print, commit, or share that file. Web unit tests and typecheck do not require the API `.env`; web E2E scripts do load it.

## Install

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm --filter api exec prisma generate
```

## Start local dependencies

The development Compose file starts MySQL, Redis, and Silo-compatible object storage. It expects the root `.env` because the MySQL service has an `env_file` entry.

```powershell
docker compose up -d mysql redis minio
```

The `storage-init` one-shot service creates the configured bucket; the API needs S3 settings if attachment storage is used. The API itself currently exposes no attachment routes.

## Migrations and seed

Use the development migration command for a local database. It invokes Prisma `migrate dev` and therefore may create a migration if the schema changes.

```powershell
corepack pnpm --filter api db:migrate
corepack pnpm --filter api db:seed
```

The seed creates one platform admin and two synthetic organizations, each with OWNER, PROJECT_MANAGER, MEMBER, and AUDITOR accounts, two projects, and five tasks per project. Every seeded user receives the configured `SEED_PASSWORD`. These records use `example.test` addresses and are for local/test use only. `db:reset` is destructive and is intentionally not included in the normal setup sequence.

## Local run

Run each process in its own terminal from the repository root:

```powershell
corepack pnpm --filter api dev
corepack pnpm --filter api worker:dev
corepack pnpm --filter web dev
```

The web client is served by Next.js (normally `http://localhost:3000`); the API listens on port 4000. For analytics, install and run the service separately:

```powershell
python -m venv services/analytics/.venv
services/analytics/.venv/Scripts/python -m pip install -e "services/analytics[dev,service]"
services/analytics/.venv/Scripts/python -m uvicorn worksphere_analytics.service.main:app --app-dir services/analytics/src --host 127.0.0.1 --port 8000
```

Set `ANALYTICS_API_KEY` in the analytics service process environment to the same local value used by the API. The analytics service command does not load the repository `.env` file itself.

Log in with a seeded account and the matching organization ID. Seeded organization IDs are generated at seed time; retrieve them from the local database. Role account email patterns are documented in `apps/api/prisma/seed.ts`.

## Tests and checks

These are available commands, not a claim that they have been run for this submission.

```powershell
corepack pnpm --filter api typecheck
corepack pnpm --filter api test
corepack pnpm --filter web typecheck
corepack pnpm --filter web lint
corepack pnpm --filter web test
python -m pytest   # run from services/analytics after installing [dev]
```

API test scripts load `.env` and require reachable MySQL and Redis. The web E2E command is `corepack pnpm --filter web e2e`; its package script explicitly loads the root `.env`, and its fixtures use a migrated and seeded database. Analytics service tests are under `services/analytics/tests`.

CI definitions are in `.github/workflows/ci.yml` (see the actual workflow file in `.github/workflows/`). It provisions MySQL and Redis and defines API, web, and Python checks. E2E is not in that workflow. Do not infer a passing CI run from the presence of the workflow.

## Deployment commands

The repository has a production-like Compose definition. It is not evidence that a production deployment has happened. Prepare `.env.production` from the placeholder template, configure secrets and a real hostname, and review the Caddy TLS setting before any public deployment.

```powershell
Copy-Item .env.production.example .env.production
# Edit .env.production locally; do not commit it.
docker compose -f docker-compose.prod.yml --env-file .env.production config
docker compose -f docker-compose.prod.yml --env-file .env.production up --build -d
docker compose -f docker-compose.prod.yml --env-file .env.production ps
```

The stack includes MySQL, Redis, Silo-compatible storage, a one-shot migration job (`prisma migrate deploy`), API, worker, analytics, web, and Caddy. To stop it, run `docker compose -f docker-compose.prod.yml --env-file .env.production down`; named data volumes persist. Do not use `down -v` unless intentionally deleting stored data.

`docker-compose.prod.yml` defaults to local HTTP (`SITE_ADDRESS=:80`) and Caddy has `auto_https off`; this is not a public HTTPS configuration. Configure a real host and TLS before public use. The repository does not document an executed deployment, evaluator approval, or PostgreSQL deployment.

## Diagrams and submission notes

- [Architecture, ER, and data-flow diagrams](docs/architecture.md)
- [Assessment notes 01–15](docs/assessments/)
- [Limitations and status](docs/limitations.md)
- [API documentation](docs/api-documentation.md) and `docs/openapi.json`
