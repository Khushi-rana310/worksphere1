# Stage 5: concurrency capstone

## Problem

Two users can read the same task and submit updates nearly simultaneously. Without protection, the later write can silently erase the earlier user's change (a lost update).

## Design

Tasks have an integer `version`, starting at 1. A PATCH must include the version the client read. In one database transaction the API reads the tenant-scoped task, checks the version and role, and conditionally updates with `WHERE id, orgId, version = clientVersion`, incrementing the version. The update count is checked before writing the `TASK_UPDATED` activity entry in that same transaction. Exactly one concurrent request can therefore succeed; losers receive `409 CONFLICT` and the latest task in `error.details.currentTask`.

No-op updates return the existing task without changing its version or creating activity. Task creation records `TASK_CREATED` with `fromVersion: null` and `toVersion: 1`. Activity is tenant-scoped, newest-first, and paginated.

## Alternatives considered

Pessimistic row locks would serialize writers and increase lock contention and deadlock risk for ordinary API edits. Last-write-wins is simpler, but silently loses user work. Optimistic locking keeps reads cheap and makes conflicts explicit so the client can reload and reconcile.

## Deadlocks and write conflicts

Prisma transaction write-conflict/deadlock errors, including `P2034`, are mapped to the same `409 CONFLICT` response and include the latest tenant-scoped task.

## Still missing

Notification deduplication is intentionally deferred to Stage 7. No notifications or queues are added here.
