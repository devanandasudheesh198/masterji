#!/bin/sh
set -e
# create the tables (safe to run every time), add demo customers only if the book is empty
npx prisma db push --skip-generate
npx tsx prisma/seed.ts
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
