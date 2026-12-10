#!/bin/sh

set -eu

cd /app

: "${BETTER_AUTH_SECRET:?BETTER_AUTH_SECRET is required}"

DATABASE_PATH="${DATABASE_PATH:-/app/data/app.db}"
PDF_STORAGE_PATH="${PDF_STORAGE_PATH:-/app/data/resumes}"
PDF_CACHE_PATH="${PDF_CACHE_PATH:-/app/data/compile-cache}"
export DATABASE_PATH PDF_STORAGE_PATH PDF_CACHE_PATH

mkdir -p "$(dirname "$DATABASE_PATH")" "$PDF_STORAGE_PATH" "$PDF_CACHE_PATH"

echo "[AutoResume] Running database migrations..."
node apps/api/dist/migrate.mjs
echo "[AutoResume] Database migrations completed."

if [ -n "${SEED_PASSWORD:-}" ]; then
  echo "[AutoResume] Seeding the initial account..."
  node apps/api/dist/seed.mjs
fi

echo "[AutoResume] Reconciling stored PDF files..."
node apps/api/dist/reconcile.mjs

echo "[AutoResume] Starting the application..."
exec "$@"
