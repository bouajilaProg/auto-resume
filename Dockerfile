FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache libc6-compat python3 make g++
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=16000 HOST=0.0.0.0
ENV DATABASE_PATH=/app/data/app.db PDF_STORAGE_PATH=/app/data/resumes PDF_CACHE_PATH=/app/data/compile-cache
RUN apk add --no-cache typst font-noto font-noto-cjk font-noto-emoji \
    && corepack enable && corepack prepare pnpm@9.15.0 --activate \
    && addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs app
COPY --from=builder --chown=app:nodejs /app /app
COPY --from=builder /app/apps/api/assets/Inter.ttf /usr/share/fonts/inter/Inter.ttf
RUN mkdir -p /app/data/resumes && chown -R app:nodejs /app/data
USER app
VOLUME ["/app/data"]
EXPOSE 16000
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s CMD node -e "fetch('http://127.0.0.1:16000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "--env-file-if-exists=.env", "apps/api/dist/server.mjs"]
