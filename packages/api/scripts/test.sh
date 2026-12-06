#!/usr/bin/env bash
# Start een wegwerp MySQL + redis (tmpfs) en draai vitest; het schema komt uit de
# migraties (test/global-setup.ts).
# Extra argumenten gaan door naar vitest, bv: pnpm test test/auth.test.ts
# TEST_DB_KEEP=1 laat de containers na afloop draaien (handig voor debuggen).
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f docker-compose.test.yml -p tickets-api-test)

"${COMPOSE[@]}" up -d --wait
if [[ "${TEST_DB_KEEP:-}" != "1" ]]; then
  trap '"${COMPOSE[@]}" down -v >/dev/null 2>&1' EXIT
fi

sql() { "${COMPOSE[@]}" exec -T -e MYSQL_PWD=test mysql mysql -uroot tickets_test; }

# opnieuw beginnen (relevant bij TEST_DB_KEEP=1)
echo "DROP DATABASE tickets_test; CREATE DATABASE tickets_test;" | sql

NODE_ENV=test pnpm exec vitest run "$@"
