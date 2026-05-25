# Multi-stage build for apps/api. Optimized for Railway / any container
# host with shared monorepo layout. Build the image from the repo root:
#
#   docker build -f apps/api/Dockerfile -t kubertube-api .

FROM node:26-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /repo

# ---- deps stage (dev + prod, used to compile) ----------------------------
FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* turbo.json ./
COPY apps/api/package.json apps/api/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/config/package.json packages/config/
COPY packages/api-types/package.json packages/api-types/
RUN pnpm install --frozen-lockfile

# ---- prod-deps stage (production only) -----------------------------------
FROM base AS prod-deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* turbo.json ./
COPY apps/api/package.json apps/api/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/config/package.json packages/config/
COPY packages/api-types/package.json packages/api-types/
RUN pnpm install --frozen-lockfile --prod

# ---- build stage ---------------------------------------------------------
FROM deps AS build
COPY apps/api ./apps/api
COPY packages ./packages
RUN pnpm --filter @kubertube/api build

# ---- runtime stage -------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=3001
WORKDIR /repo

# Create non-root user before copying anything chown-able.
RUN addgroup -S app && adduser -S app -G app

# Preserve the pnpm workspace layout so symlinked workspace deps resolve.
COPY --from=prod-deps --chown=app:app /repo ./
COPY --from=build --chown=app:app /repo/apps/api/src ./apps/api/src
COPY --from=build --chown=app:app /repo/packages ./packages

USER app
WORKDIR /repo/apps/api
EXPOSE 3001
CMD ["pnpm", "exec", "tsx", "src/index.ts"]
