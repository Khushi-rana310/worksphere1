# API conventions

All resource URLs use `/api/v1/<resource>` and plural nouns. Milestones are nested under `/api/v1/projects/:projectId/milestones`. The organization is always taken from the verified access-token claim; it is never accepted from request data.

## Pagination

List endpoints accept `page` (1-based, default `1`), `pageSize` (default `20`, maximum `100`) and the optional `status` filter. A `pageSize` above 100 is rejected with `400`. Responses contain `{ data, pagination: { page, pageSize, total, totalPages } }`.

## Errors

Errors use `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`. Validation errors additionally include `details`, an array of `{ field, message }`. A resource outside the caller's organization is indistinguishable from a missing resource and returns `404`.

## Role matrix

| Role | Read | Create/update/delete |
| --- | --- | --- |
| OWNER | Yes | Yes |
| PROJECT_MANAGER | Yes | Yes |
| MEMBER | Yes | No |
| AUDITOR | Yes | No |
