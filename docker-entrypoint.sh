#!/bin/sh
set -eu
: "${BETTER_AUTH_SECRET:?BETTER_AUTH_SECRET is required}"
pnpm db:migrate
if [ -n "${SEED_PASSWORD:-}" ]; then
  pnpm db:seed
fi
pnpm db:reconcile
exec "$@"
