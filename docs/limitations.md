# Limitations

## Database requirement and approval status

**PostgreSQL is NOT IMPLEMENTED.** The stated requirement is PostgreSQL, but `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/migration_lock.toml`, the checked-in migration SQL, development/production Compose files, and CI use MySQL. The repository contains no PostgreSQL schema, adapter, migration set, or PostgreSQL CI service. No approval record for this deviation was found; evaluator approval is **PENDING**.

These notes describe repository evidence only. A Compose file or test suite does not prove a deployment or successful run. The repository contains no recorded evaluator decision.

## Object storage and attachments

Storage uses Silo, a pinned community fork of MinIO licensed under AGPL-3.0. MinIO's Docker Hub repositories were deleted and its upstream is archived. The `minio` service is shown as `running`, not `healthy`, because it has no healthcheck; `storage-init` waits for it and retries until the S3 API is ready. The application only speaks the S3 API, so the server can be swapped by configuration for Garage, SeaweedFS, or cloud S3.

## Worker health

The worker has no healthcheck. Although it uses the API image, the image's HTTP healthcheck does not apply because the worker process has no HTTP server. Worker liveness is observable through its logs and the BullMQ queue state. A heartbeat-based healthcheck would be a possible improvement.

## Inbound webhooks

`POST /api/v1/webhooks/test-provider` is a signed test endpoint that stores events idempotently and does not modify tenant data. Email, attachments, and integration with any real provider are **not implemented**.

## Web application coverage

The API includes modules for milestones, teams, invitations, comments, notifications, audit events, and analytics. Several corresponding user-facing workflows are **NOT IMPLEMENTED** in the current web client. In particular, the web app does not provide attachment management, email delivery, analytics dashboards, notification inbox, or failed-job administration screens.

## Deployment and verification

`docker-compose.prod.yml` is a production-like deployment definition, not proof of a production deployment. Caddy is configured for local HTTP by default (`auto_https off`); public HTTPS requires configuration changes. No deployment execution or external evaluator approval is documented.
