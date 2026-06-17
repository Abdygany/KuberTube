# Production Dockerfile for apps/web (Next.js 15). Build from repo root:
#   docker build -f apps/web/Dockerfile -t kubertube-web .
#
# Build-time env: only NEXT_PUBLIC_API_URL is required (baked into the
# client bundle as a public value). Server-only secrets (BETTER_AUTH_SECRET,
# ENCRYPTION_KEY, DATABASE_URL) are NEVER baked into the image — they live
# only in the api service's runtime env. The web container does not need them.

FROM node:26-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /repo

# ---- deps stage ----------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* turbo.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/config/package.json packages/config/
COPY packages/api-types/package.json packages/api-types/
RUN pnpm install --frozen-lockfile

# ---- build stage ---------------------------------------------------------
FROM deps AS build
COPY apps/web ./apps/web
COPY apps/api ./apps/api
COPY packages ./packages
ENV NEXT_TELEMETRY_DISABLED=1
# Only public env baked in. Real api URL injected via build-arg.
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
RUN pnpm --filter @kubertube/web build

# ---- runtime stage -------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo

RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /repo ./

USER app
WORKDIR /repo/apps/web
EXPOSE 3000
CMD ["pnpm", "start"]
