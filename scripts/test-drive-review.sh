#!/usr/bin/env bash
# Real database regressions, isolated from the application's database and TCP ports.
set -euo pipefail
cd "$(dirname "$0")/.."
for tool in initdb pg_ctl createdb pnpm node; do
  command -v "$tool" >/dev/null || { echo "Missing test prerequisite: $tool" >&2; exit 1; }
done
TEST_DIR=$(mktemp -d /tmp/ivc-drive-sync-XXXXXX)
trap 'pg_ctl -D "$TEST_DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TEST_DIR"' EXIT
initdb -D "$TEST_DIR/data" -U runner --auth=trust --no-locale > "$TEST_DIR/setup.log"
pg_ctl -D "$TEST_DIR/data" -l "$TEST_DIR/server.log" -o "-k $TEST_DIR -h '' -p 55442" -w start
createdb -h "$TEST_DIR" -p 55442 -U runner drive_sync_test
DRIVE_SYNC_TEST_SOCKET="$TEST_DIR" pnpm --filter @workspace/api-server exec tsx --test src/lib/driveIndexSync.test.ts
createdb -h "$TEST_DIR" -p 55442 -U runner drive_import_concurrency_test
TEST_DB="postgresql://runner@localhost:55442/drive_import_concurrency_test?host=$TEST_DIR"
DATABASE_URL="$TEST_DB" pnpm --filter @workspace/db run push
DRIVE_IMPORT_TEST_DATABASE_URL="$TEST_DB" pnpm --filter @workspace/api-server exec tsx --test src/routes/drive.combine.test.ts
DRIVE_IMPORT_TEST_DATABASE_URL="$TEST_DB" pnpm --filter @workspace/api-server exec tsx --test src/routes/drive.import.test.ts
node --experimental-strip-types --test artifacts/infinite-vibes-hq/tests/*.test.mjs
