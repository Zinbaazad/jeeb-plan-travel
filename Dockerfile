# syntax=docker/dockerfile:1.7

ARG NODE_IMAGE=node:24.23.0-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
FROM ${NODE_IMAGE} AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get -o Acquire::Check-Valid-Until=false update -y \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS npm-base
ARG NPM_VERSION=11.21.3
ENV npm_config_fetch_retries=5 \
    npm_config_fetch_retry_mintimeout=20000 \
    npm_config_fetch_retry_maxtimeout=120000 \
    PRISMA_ENGINES_MIRROR=https://registry.npmmirror.com/-/binary/prisma
COPY package.json package-lock.json .nvmrc ./
RUN --mount=type=cache,target=/root/.npm \
    npm install --global "npm@${NPM_VERSION}" --no-audit --no-fund \
    && test "$(npm --version)" = "${NPM_VERSION}" \
    && test "$(node --version)" = "v$(tr -d '[:space:]' < .nvmrc)" \
    && node -p '`Node ${process.version} ABI ${process.versions.modules} ${process.platform}/${process.arch}`'

FROM npm-base AS production-deps
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --prefer-offline --no-audit --no-fund

FROM npm-base AS source
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY . .
RUN --network=none test ! -e .git && test ! -e .next && test ! -e dist && test ! -e .npmrc \
    && test ! -e node_modules/.t010-context-fixture \
    && test -z "$(find . -maxdepth 1 -name '.env*' -print -quit)"
RUN npx prisma generate

FROM source AS web-build
RUN --network=none npm run build

FROM source AS worker-build
RUN --network=none npm run build:worker

FROM base AS worker
ENV NODE_ENV=production
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=worker-build /app/node_modules/.prisma/client ./node_modules/.prisma/client
COPY --from=worker-build /app/dist ./dist
COPY --from=worker-build /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=worker-build /app/prisma/migrations ./prisma/migrations
USER node
CMD ["node", "dist/worker.js"]

FROM base AS web
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=web-build /app/.next/standalone ./
COPY --from=web-build /app/public ./public
COPY --from=web-build /app/.next/static ./.next/static
RUN install -d -o node -g node .next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
