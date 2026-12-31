#!/usr/bin/env bash
# Builds the site against the stand-in database, then runs every browser test. The live database is never touched.
set -euo pipefail
cd "$(dirname "$0")/.."
export NEXT_PUBLIC_SUPABASE_URL=${TEST_SUPABASE_URL:-http://127.0.0.1:54399} NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${TEST_SUPABASE_KEY:-test}
pids=(); trap 'kill "${pids[@]}" 2>/dev/null || true' EXIT
[ -n "${TEST_SUPABASE_URL:-}" ] || { node tests/fake-supabase.mjs & pids+=($!); sleep .5; }
rm -rf .next/cache/fetch-cache
npx next build
node_modules/.bin/next start -p 3000 & pids+=($!)
for _ in $(seq 40); do curl -sf -o /dev/null http://localhost:3000 && break; sleep .25; done
npx playwright test --trace off "$@"
