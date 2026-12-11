# Architecture and data flow

Diagrams below reflect checked-in application code and Compose definitions. They describe intended connections, not a verified running deployment.

## Component architecture

```mermaid
flowchart LR
  Browser[Browser]
  Web[Next.js web<br/>apps/web]
  API[Express API<br/>apps/api]
  DB[(MySQL 8.4<br/>Prisma)]
  Redis[(Redis 7<br/>queues and pub/sub)]
  Worker[BullMQ worker<br/>apps/api/src/worker.ts]
  Analytics[FastAPI analytics<br/>services/analytics]
  S3[Silo-compatible S3 storage]
  Proxy[Caddy reverse proxy]

  Browser --> Proxy
  Proxy --> Web
  Proxy --> API
  Web -->|HTTP /api/v1| API
  API --> DB
  API --> Redis
  API -->|project/task aggregates| Analytics
  API -. configured S3 client .-> S3
  Worker --> Redis
  Worker --> DB
  Redis -. notifications and events .-> Worker
```

In local development, web and API may be run directly while MySQL/Redis/storage run in Compose. Production-like Compose isolates database, Redis, worker, analytics, and migration job on an internal network; Caddy fronts web and API. `docker-compose.prod.yml` does include the analytics service.

## ER diagram

```mermaid
erDiagram
  ORGANIZATION ||--o{ MEMBERSHIP : has
  USER ||--o{ MEMBERSHIP : joins
  ORGANIZATION ||--o{ TEAM : owns
  TEAM ||--o{ TEAM_MEMBER : includes
  USER ||--o{ TEAM_MEMBER : participates
  ORGANIZATION ||--o{ INVITATION : issues
  ORGANIZATION ||--o{ PROJECT : owns
  PROJECT ||--o{ MILESTONE : groups
  PROJECT ||--o{ TASK : contains
  MILESTONE o|--o{ TASK : schedules
  TASK o|--o{ TASK : parent_of
  USER o|--o{ TASK : assigned
  TASK ||--o{ COMMENT : has
  USER ||--o{ COMMENT : authors
  TASK ||--o{ ATTACHMENT : references
  TASK o|--o{ ACTIVITY_ENTRY : records
  USER ||--o{ ACTIVITY_ENTRY : performs
  ORGANIZATION ||--o{ AUDIT_EVENT : records
  USER o|--o{ AUDIT_EVENT : performs
  USER ||--o{ REFRESH_TOKEN : owns
  ORGANIZATION ||--o{ NOTIFICATION : scopes
  USER ||--o{ NOTIFICATION : receives
  ORGANIZATION o|--o{ FAILED_JOB : scopes
```

`ProcessedEvent` is a standalone unique event-key table. `ProviderWebhookEvent` is a standalone table with a unique provider event ID. Relations above follow Prisma relations; tenant scoping is also enforced in application queries. The schema has ordinary foreign keys and several `orgId` indexes; it does not define composite foreign keys pairing every tenant ID with related record IDs.

## Selected data flows

```mermaid
sequenceDiagram
  actor User
  participant Web as Next.js client
  participant API as Express API
  participant DB as MySQL / Prisma
  participant Redis as Redis / BullMQ
  participant Worker as API worker
  participant Analytics as FastAPI analytics

  User->>Web: Sign in with credentials and organization
  Web->>API: POST /api/v1/auth/login
  API->>DB: Verify user and membership; persist refresh-token hash
  API-->>Web: Access token + httpOnly refresh cookie
  Web->>API: Authenticated project/task request
  API->>DB: Verify tenant and role; query or update org-scoped rows
  API-->>Web: Data or structured error with requestId

  User->>Web: Edit task with version
  Web->>API: PATCH task (version)
  API->>DB: Conditional tenant-scoped version update + activity
  alt Stale version
    API-->>Web: 409 with latest task
  else Successful change
    API-->>Web: Updated task
    API-)Redis: Queue notification / publish event
    Redis-)Worker: Deliver queued work
    Worker->>DB: Insert deduplicated notification
  end

  User->>Web: Request project analytics
  Web->>API: GET project analytics
  API->>DB: Confirm project tenant and select up to 5000 tasks
  API->>Analytics: Send selected aggregate input with service API key
  Analytics-->>API: Health/workload calculations
  API-->>Web: Analytics response or safe service error
```

The webhook path is separate: `POST /api/v1/webhooks/test-provider` validates a timestamped HMAC and payload, then stores the event idempotently. It does not dispatch tenant changes or connect a real provider.
