# Build context is the repo root (see docker-compose.yml).
FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable
WORKDIR /repo

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY api/package.json api/
COPY api/prisma api/prisma
RUN pnpm install --frozen-lockfile --filter api

COPY api api
RUN pnpm --filter api build

WORKDIR /repo/api
ENV NODE_ENV=production
EXPOSE 4000
# Apply pending migrations, then serve.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
