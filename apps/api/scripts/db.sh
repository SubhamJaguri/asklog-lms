#!/usr/bin/env bash
# A Postgres 18 for local development and tests, kept in apps/api/.pgdata and
# listening on localhost:5022, or ASKLOG_DB_PORT (so it never collides with
# another Postgres).
#
# It has production's roles: the first start runs
# deployment/kubernetes/postgres/init-app-role.sh itself, so the `asklog`
# database belongs to asklog_owner, the api's login `asklog` may only change
# rows, and migrations run as `asklog_migrator` switched to the owner. Local
# logins need no password (trust, on localhost only).
#
# The binaries come from nix: `postgresql_18`. When pg_ctl on PATH is
# Postgres 18 it is used as is; otherwise the package is built on demand with
# `nix build` (cached in the nix store, nothing installed globally).
#
#   pnpm db:start   create the cluster on first run, start it, and apply migrations
#   pnpm db:stop
set -euo pipefail

cd "$(dirname "$0")/.."
DATA="${ASKLOG_DB_DATA:-$PWD/.pgdata}"
PORT="${ASKLOG_DB_PORT:-5022}"
INIT_SCRIPT="$PWD/../../deployment/kubernetes/postgres/init-app-role.sh"

has_postgres_18() {
  command -v pg_ctl >/dev/null && [[ "$(pg_ctl --version)" =~ \ 18\. ]]
}

if ! has_postgres_18; then
  if ! command -v nix >/dev/null; then
    echo "Postgres 18 not found, and nix is not available to build it" >&2
    exit 1
  fi
  PG="$(nix build --no-link --print-out-paths --impure --expr 'with import <nixpkgs> {}; postgresql_18')"
  export PATH="$PG/bin:$PATH"
else
  # Through its real folder: initdb finds its data files next to itself, and
  # a profile's symlinked bin/ may have no share/ beside it.
  PATH="$(dirname "$(realpath "$(command -v pg_ctl)")"):$PATH"
  export PATH
fi

export PGHOST=localhost PGPORT="$PORT"

case "${1:-}" in
  start)
    if [ ! -f "$DATA/PG_VERSION" ]; then
      initdb --pgdata="$DATA" --username=postgres --auth=trust --encoding=UTF8 --no-locale >/dev/null
    fi
    # Everything here connects over TCP. A Unix socket's path may not pass
    # 103 bytes, so a deep data directory (a nested worktree's) has none.
    SOCKETS="$DATA"
    [ ${#DATA} -gt 85 ] && SOCKETS=""
    if ! pg_ctl status --pgdata="$DATA" >/dev/null; then
      pg_ctl start --pgdata="$DATA" --log="$DATA/server.log" --wait \
        -o "-p $PORT -k '$SOCKETS' -c listen_addresses=localhost" >/dev/null
    fi
    if [ -z "$(psql -U postgres -d postgres -tAc "select 1 from pg_roles where rolname = 'asklog_owner'")" ]; then
      # Passwords are unused under trust; the script requires them.
      POSTGRES_USER=postgres ASKLOG_APP_PASSWORD=local ASKLOG_MIGRATOR_PASSWORD=local \
        sh "$INIT_SCRIPT" >/dev/null
    fi
    PGUSER=asklog_migrator PGDATABASE=asklog tsx src/db/migrate.ts
    echo "Postgres is up: postgres://asklog@localhost:$PORT/asklog (the api's login)"
    ;;
  stop)
    pg_ctl stop --pgdata="$DATA" --mode=fast
    ;;
  *)
    echo "usage: $0 start|stop" >&2
    exit 64
    ;;
esac
