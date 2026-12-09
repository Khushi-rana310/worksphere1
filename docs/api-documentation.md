# API documentation

The Express API documentation is available at `/api/docs`; the raw OpenAPI 3.0 document is at `/api/openapi.json`. The generated files are kept in `docs/openapi.json` and `docs/postman/`.

From the repository root, run `corepack pnpm --filter api openapi:export` to regenerate the pretty-printed OpenAPI document, then `corepack pnpm --filter api postman:export` to regenerate the Postman collection and local environment. The environment uses `baseUrl` `http://localhost:4000` and an intentionally empty `accessToken`.

To try an authenticated request in Swagger UI, call the login endpoint with a development account, copy the returned `accessToken`, click **Authorize**, enter `Bearer <accessToken>` (or just the token), and execute an endpoint. Refresh tokens remain in the httpOnly cookie.

Known gaps: webhook and attachment endpoints are not implemented, so they are not documented.
