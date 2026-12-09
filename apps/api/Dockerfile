FROM node:22-bookworm-slim AS base
WORKDIR /workspace
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY apps/api/tsconfig.json apps/api/tsconfig.json
COPY apps/api/prisma apps/api/prisma
COPY apps/api/src apps/api/src
RUN pnpm --filter api exec prisma generate
RUN pnpm --filter api build
RUN pnpm deploy --filter api --prod /prod
RUN cd /prod && /workspace/apps/api/node_modules/.bin/prisma generate --schema=/prod/prisma/schema.prisma

FROM base AS runtime
WORKDIR /app
COPY --from=build /prod/package.json ./package.json
COPY --from=build /prod/node_modules ./node_modules
COPY --from=build /prod/dist ./dist
COPY --from=build /prod/prisma ./prisma
COPY scripts/create-bucket.mjs ./scripts/create-bucket.mjs
RUN node -e "const { PrismaClient } = require('@prisma/client'); new PrismaClient(); console.log('prisma client ok')" \
  && node -e "require.resolve('@aws-sdk/client-s3'); require('node:fs').accessSync('scripts/create-bucket.mjs')"
RUN useradd --create-home --uid 10001 app \
  && chown -R app:app /app
USER app
ENV NODE_ENV=production PORT=4000
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "require('node:http').get('http://127.0.0.1:4000/health', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"
CMD ["node", "dist/server.js"]

FROM build AS migrate
WORKDIR /workspace
ENV NODE_ENV=production
CMD ["pnpm", "--filter", "api", "exec", "prisma", "migrate", "deploy"]
