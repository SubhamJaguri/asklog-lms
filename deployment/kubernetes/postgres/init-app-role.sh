#!/bin/sh
# Run once by the postgres image's entrypoint, when it first creates the data
# directory. Sets up the `asklog` database with three roles:
#
#   postgres      superuser, administration only (from the image)
#   asklog_owner  owns the database and everything in it; cannot log in.
#                 Schema changes run as this role (`SET ROLE asklog_owner`),
#                 and a migration login, when there is one, is a member of it.
#   asklog        the api's login: may connect to `asklog` only and read and
#                 write rows in its tables, but not change the schema
#
# Neither password is in git (deployment/README.md).
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  --set app_password="$ASKLOG_APP_PASSWORD" <<'SQL'
CREATE ROLE asklog_owner NOLOGIN;
CREATE ROLE asklog LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
  PASSWORD :'app_password';

CREATE DATABASE asklog OWNER asklog_owner;
REVOKE ALL ON DATABASE asklog FROM PUBLIC;
GRANT CONNECT ON DATABASE asklog TO asklog;

-- The maintenance databases are for the superuser only.
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;
REVOKE CONNECT ON DATABASE template1 FROM PUBLIC;

\connect asklog
-- `public` belongs to the database owner (pg_database_owner), so only
-- asklog_owner may create objects there.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO asklog;
-- Rows in every table and sequence asklog_owner creates, now or later.
ALTER DEFAULT PRIVILEGES FOR ROLE asklog_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO asklog;
ALTER DEFAULT PRIVILEGES FOR ROLE asklog_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO asklog;
SQL
