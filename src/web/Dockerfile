# Build from the repository root
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@12.6.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY src/web/package.json src/web/
RUN pnpm install --frozen-lockfile --filter madouai-tools-web...
COPY src/web src/web
RUN pnpm --filter madouai-tools-web build

FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /repo/src/web/.output ./.output
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/tools/2fa" >/dev/null || exit 1
CMD ["node", ".output/server/index.mjs"]
