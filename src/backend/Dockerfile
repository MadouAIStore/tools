# Build from the repository root. The Haze build emits dist/index.mjs.
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@12.6.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY src/backend/package.json src/backend/
RUN pnpm install --frozen-lockfile --filter madouai-tools-backend...
COPY src/backend src/backend
RUN pnpm --filter madouai-tools-backend build
RUN pnpm deploy --legacy --filter madouai-tools-backend --prod /runtime

FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=16556 TRUST_PROXY=true
WORKDIR /app
COPY --from=build /runtime ./
RUN mkdir -p /app/storage && chown -R node:node /app
USER node
VOLUME ["/app/storage"]
EXPOSE 16556
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health/live" >/dev/null || exit 1
CMD ["node", "dist/index.mjs"]
