#!/usr/bin/env bash
# Starts a local copy of the database from nothing, builds the site against it, then runs every test. The live database is never touched.
set -euo pipefail
cd "$(dirname "$0")/.."
S=${KC_STACK_DIR:-/opt/kc-stack}; site=""; plain=""
stop() {
  for p in $site $plain; do kill "$p" 2>/dev/null || true; done
  for f in "$S"/*.pid; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null; rm -f "$f"; done
  as=(); [ "$(id -u)" = 0 ] && as=(setpriv --reuid=postgres --regid=postgres --clear-groups)
  "${as[@]}" "${PGBIN:-/usr/lib/postgresql/16/bin}/pg_ctl" -D "$S/pg" -m fast stop >/dev/null 2>&1 || true
}
trap stop EXIT
scripts/local-stack/start.sh
set -a; . "$S/env.local"; set +a
node tests/seed.mjs
rm -rf .next/cache/fetch-cache
# The search and filter tests need no site, so they run while it builds.
npx playwright test --trace off --project=lib --output=test-results/lib & lib=$!
npx next build
wait "$lib"
node_modules/.bin/next start -p 3000 & site=$!
# The same site without its secret keys, the way it runs before online ordering is set up.
env -u SUPABASE_SERVICE_ROLE_KEY -u RAZORPAY_KEY_ID -u RAZORPAY_KEY_SECRET -u RESEND_API_KEY -u WHATSAPP_TOKEN -u SHIPROCKET_PASSWORD -u SHIPROCKET_WEBHOOK_TOKEN -u CRON_SECRET node_modules/.bin/next start -p 3002 & plain=$!
for port in 3000 3002; do for _ in $(seq 40); do curl -sf -o /dev/null http://localhost:$port && break; sleep .25; done; done
npx playwright test --trace off --project=shop --project=orders --project=accounts --project=admin --project=manage --project=connect --project=care "$@"
