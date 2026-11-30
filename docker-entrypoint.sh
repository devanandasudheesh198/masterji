#!/bin/sh
set -e
# create the tables (safe to run every time), add demo customers only if the book is empty
npx prisma db push --skip-generate
# demo customers only when asked (docker compose turns this on; a real deployment does not)
if [ "${SEED_DEMO:-false}" = "true" ]; then npx tsx prisma/seed.ts; fi
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
