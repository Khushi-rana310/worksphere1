# WorkSphere: rules for the agent

Multi-tenant project management SaaS. pnpm monorepo.
Stack: Next.js App Router + TypeScript + Tailwind (apps/web), Express + TypeScript (apps/api), MySQL 8 via Prisma, Redis + BullMQ, Python FastAPI (services/analytics), Vitest + Supertest, pytest, Playwright, Docker Compose, GitHub Actions.

Environment: Windows with PowerShell. Use pnpm only. No bash-only scripts; write Node (.mjs) scripts for automation.

Rules:
- Every tenant table has org_id and every query filters by org_id (tenant isolation).
- Authorization is enforced on the server, never only in the UI.
- Validate all input on the server with zod.
- API errors: { error: { code, message, requestId } }. Never return stack traces or secrets.
- Never commit secrets. Only .env.example with placeholders.
- Every feature needs tests: success, invalid input, authorization or tenant boundary, one failure path.
- Do not mock anything silently. A stub must have a TODO comment saying it is a stub.
- Do only what the prompt asks. No extra features or libraries.
- Do not run git commit or git push. The user commits.
- When finished, run typecheck and tests, and report the real output. If something fails, say so; do not claim success.