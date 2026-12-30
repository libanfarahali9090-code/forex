#!/usr/bin/env bash
# Runs the migrations and RLS tests on a throwaway PostgreSQL 15+ cluster.
# Usage (as a non-root user): PGBIN=/usr/lib/postgresql/16/bin supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d)"
trap '"$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$PGBIN/initdb" -D "$DIR/data" -U postgres >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
for f in tests/shim.sql migrations/*.sql tests/rls_test.sql; do
  "$PGBIN/psql" -h "$DIR" -U postgres -v ON_ERROR_STOP=1 -q -o /dev/null -f "$f" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //'
done
echo "All RLS tests passed."
