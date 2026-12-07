# Database decisions

- **Tenant ownership:** Every tenant-owned record carries `orgId`, has a foreign key to `Organization`, and an index beginning with `orgId`. This makes tenant scoping explicit and supports the server-side isolation rule.
- **Task version:** `Task.version` starts at 1 and is incremented by updates so concurrent writes and task history can use optimistic concurrency checks.
- **ActivityEntry vs AuditEvent:** Activity entries describe task/project collaboration history and can include versioned field changes. Audit events are the durable security/compliance trail for actions on any entity, with actor, entity, and metadata fields.
- **ProcessedEvent:** This table records consumed event keys with a unique constraint, making event handlers idempotent across retries.
