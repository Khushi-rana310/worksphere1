# Production-like Docker environment

`docker-compose.prod.yml` runs MySQL, Redis, the API, worker, analytics, Next.js web, a one-shot migration job, and Caddy. The `edge` network contains Caddy, web, and API; the `internal` network contains API, worker, analytics, MySQL, Redis, and migrate. Named volumes persist MySQL, Redis, and Caddy state.

Object storage is provided by Silo, a pinned community fork of MinIO licensed under AGPL-3.0. MinIO's Docker Hub repositories were deleted and its upstream is archived. The `minio` service shows `running`, not `healthy`, because it has no healthcheck; `storage-init` waits for the service to start and retries bucket creation until the S3 API is ready. The application speaks only the S3 API, so the server can be swapped by configuration for Garage, SeaweedFS, or cloud S3.

The development Compose project is named `worksphere-dev`; the production-like project is named `worksphere-prod`, and production containers are named `worksphere-prod-*`. Because the development project name changes the generated volume names, the development database starts empty after this change. Re-create it with `pnpm --filter api db:migrate` and `pnpm --filter api db:seed`.

Only Caddy publishes host ports 80 and 443. All application and data services stay on Docker networks so the proxy is the single browser origin. For a local run, copy `.env.production.example` to the git-ignored `.env.production`, replace placeholders with throwaway values, and run:

```powershell
docker compose -f docker-compose.prod.yml --env-file .env.production up --build -d
docker compose -f docker-compose.prod.yml --env-file .env.production ps
node scripts/smoke-test.mjs http://localhost
```

Validate the Caddyfile with:

```powershell
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm --no-deps --entrypoint caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

`auto_https off` is only for local HTTP testing. For a real domain deployment, remove it during the deployment stage so Caddy can obtain TLS certificates.

The `migrate` service uses the API image's migration target and runs `prisma migrate deploy` after MySQL is healthy. `storage-init` uses the same API image to create the configured bucket and must complete successfully before API starts. The same API image is used for the worker; it overrides only its command. The worker has no healthcheck: the API image's HTTP healthcheck does not apply because the worker process has no HTTP server. Worker liveness is observable through its logs and the BullMQ queue state. A heartbeat-based worker healthcheck would be a possible improvement.

Known gaps: local Caddy has no TLS, and image scanning is not configured yet. The refresh cookie is `Secure` in production; browsers accept that on `localhost`, but a non-localhost deployment needs HTTPS. Keep `NEXT_PUBLIC_API_URL` and `WEB_ORIGIN` set to `http://localhost` for the local single-origin setup.
