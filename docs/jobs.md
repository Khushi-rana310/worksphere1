# Background jobs

Task create/update commits first. After commit, the API best-effort enqueues a `notifications` job for an assignee different from the actor and publishes an org-scoped realtime event. A deterministic job ID (`notif:{taskId}:v{version}:{userId}`) prevents duplicate queue work; the Notification unique key (`userId`, `dedupeKey`) is a second idempotency layer, so duplicate delivery or retries still insert one row.

Jobs use five attempts with exponential backoff starting at one second, retain a bounded number of completed jobs, and retain failed jobs. A final failure is recorded once in FailedJob with only the error message. Owners can list failed jobs and retry an unresolved job; retry marks it resolved and reuses the same job ID. An hourly repeatable reminder job finds due, non-DONE assigned tasks and uses `reminder:{taskId}:{yyyy-mm-dd}` as its dedupe key.

The worker handles SIGTERM/SIGINT by closing the BullMQ worker, which stops new work and waits for the active job, then closes Redis and exits successfully. Redis pub/sub uses a separate connection from queue connections. Known gap: a process crash between the database commit and enqueue can lose a notification; an outbox table would fix that gap. Enqueue failures are logged with the request ID and never roll back the task update.
