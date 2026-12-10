# syntax=docker/dockerfile:1.7

FROM node:24-alpine AS base

ENV PNPM_HOME=/pnpm \
    COREPACK_HOME=/opt/corepack \
    PATH=/pnpm:$PATH

WORKDIR /app

RUN corepack enable \
    && corepack prepare pnpm@9.15.0 --activate \
    && pnpm config set store-dir /pnpm/store \
    && chmod -R a+rX /opt/corepack

# ---------------------------------------------------------------------------
# Full dependency install, including the build toolchain.
# ---------------------------------------------------------------------------
FROM base AS deps

RUN apk add --no-cache libc6-compat python3 make g++

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web2/package.json apps/web2/
COPY packages/domain/package.json packages/domain/
COPY packages/generator/package.json packages/generator/

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile

# ---------------------------------------------------------------------------
# Compile the web app, API, shared packages, and the database CLI bundles.
# ---------------------------------------------------------------------------
FROM deps AS build

COPY . .
RUN pnpm build

# ---------------------------------------------------------------------------
# Production-only dependencies for the runtime image.
# ---------------------------------------------------------------------------
FROM base AS prod-deps

RUN apk add --no-cache libc6-compat python3 make g++

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web2/package.json apps/web2/
COPY packages/domain/package.json packages/domain/
COPY packages/generator/package.json packages/generator/

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --prod --frozen-lockfile

# ---------------------------------------------------------------------------
# Runtime image
# ---------------------------------------------------------------------------
FROM base AS runtime

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=16000 \
    DATABASE_PATH=/app/data/app.db \
    PDF_STORAGE_PATH=/app/data/resumes \
    PDF_CACHE_PATH=/app/data/compile-cache \
    WEB_DIST_PATH=/app/apps/web2/dist

RUN apk add --no-cache \
        typst \
        fontconfig \
        font-noto \
        font-noto-cjk \
        font-noto-emoji \
    && addgroup -S -g 1001 nodejs \
    && adduser -S -u 1001 -G nodejs app

COPY --from=prod-deps --chown=app:nodejs /app /app

COPY --from=build --chown=app:nodejs /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=app:nodejs /app/apps/web2/dist ./apps/web2/dist
COPY --from=build --chown=app:nodejs /app/packages/domain/dist ./packages/domain/dist
COPY --from=build --chown=app:nodejs /app/packages/generator/dist ./packages/generator/dist
COPY --from=build --chown=app:nodejs /app/packages/generator/template ./packages/generator/template
COPY --from=build --chown=app:nodejs /app/drizzle ./drizzle

COPY apps/api/assets/Inter.ttf /usr/share/fonts/truetype/inter/Inter.ttf
COPY --chown=app:nodejs --chmod=0755 docker-entrypoint.sh ./

RUN mkdir -p /app/data/resumes /app/data/compile-cache \
    && fc-cache -f \
    && chown -R app:nodejs /app/data

USER app

EXPOSE 16000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:16000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["pnpm", "start"]
