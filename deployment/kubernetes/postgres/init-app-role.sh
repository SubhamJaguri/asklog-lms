#!/bin/sh
# Run once by the postgres image's entrypoint, when it first creates the data
# directory: creates the api's own login, `asklog`, and the `asklog` database
# it owns. The api uses only this role; the `postgres` superuser stays for
# administration. Neither password is in git (deployment/README.md).
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  --set app_password="$ASKLOG_APP_PASSWORD" <<'SQL'
-- No superuser, no role or database creation: it owns its database and
-- nothing else.
CREATE ROLE asklog LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
  PASSWORD :'app_password';
-- As the database owner it also owns its `public` schema
-- (pg_database_owner) and may create tables there.
CREATE DATABASE asklog OWNER asklog;
-- Only the owner (and the superuser) may connect.
REVOKE ALL ON DATABASE asklog FROM PUBLIC;
SQL
