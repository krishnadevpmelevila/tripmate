#!/usr/bin/env bash
# Runs a user-owned PostgreSQL + PostGIS cluster in .data/postgres (no Docker, no sudo after
# the PostGIS package is installed). Listens on 127.0.0.1:5432 only.
#   infrastructure/scripts/local-postgres.sh init|start|stop|status
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DATA="$ROOT/.data/postgres"
LOG="$ROOT/.data/postgres.log"
PORT="${PGPORT:-5432}"

# Prefer the newest server install (Debian/Ubuntu layout), then whatever pg_config reports.
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
if [[ ! -x "${BIN:-}/pg_ctl" ]] && command -v pg_config >/dev/null; then
  BIN="$(pg_config --bindir)"
fi
[[ -x "$BIN/pg_ctl" ]] || { echo "pg_ctl not found. Install PostgreSQL 16+ and PostGIS 3."; exit 1; }

case "${1:-}" in
  init)
    [[ -d "$DATA" ]] && { echo "Cluster already exists at $DATA"; exit 0; }
    mkdir -p "$ROOT/.data"
    pw="$(mktemp)"; echo "tripmate" > "$pw"
    "$BIN/initdb" -D "$DATA" -U tripmate --pwfile="$pw" --auth=scram-sha-256 -E UTF8 --locale=C.UTF-8 >/dev/null
    rm -f "$pw"
    "$0" start
    PGPASSWORD=tripmate "$BIN/psql" -h 127.0.0.1 -p "$PORT" -U tripmate -d postgres -q \
      -c "CREATE DATABASE tripmate" -c "CREATE DATABASE tripmate_test"
    echo "Created databases tripmate and tripmate_test (user tripmate / password tripmate — local only)."
    ;;
  start)
    "$BIN/pg_ctl" -D "$DATA" -l "$LOG" -w \
      -o "-c listen_addresses=127.0.0.1 -c port=$PORT -c unix_socket_directories=$ROOT/.data" start
    ;;
  stop) "$BIN/pg_ctl" -D "$DATA" -m fast stop ;;
  status) "$BIN/pg_ctl" -D "$DATA" status ;;
  *) echo "usage: $0 init|start|stop|status"; exit 2 ;;
esac
