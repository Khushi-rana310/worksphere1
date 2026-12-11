# Limitations

## Object storage and attachments

Storage uses Silo, a pinned community fork of MinIO licensed under AGPL-3.0. MinIO's Docker Hub repositories were deleted and its upstream is archived. The `minio` service is shown as `running`, not `healthy`, because it has no healthcheck; `storage-init` waits for it and retries until the S3 API is ready. The application only speaks the S3 API, so the server can be swapped by configuration for Garage, SeaweedFS, or cloud S3.

## Worker health

The worker has no healthcheck. Although it uses the API image, the image's HTTP healthcheck does not apply because the worker process has no HTTP server. Worker liveness is observable through its logs and the BullMQ queue state. A heartbeat-based healthcheck would be a possible improvement.

## Inbound webhooks

`POST /api/v1/webhooks/test-provider` is a signed test endpoint that stores events idempotently and does not modify tenant data. Email, attachments, and integration with any real provider are **not implemented**.
