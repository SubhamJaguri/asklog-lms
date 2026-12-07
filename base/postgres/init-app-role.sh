#!/bin/sh
# Run once by the postgres image's entrypoint, when it first creates the data
# directory. Sets up the `asklog` database with four roles:
#
#   postgres         superuser, administration only (from the image)
#   asklog_owner     owns the database and everything in it; cannot log in.
#                    Schema changes run as this role (`SET ROLE asklog_owner`).
#   asklog_migrator  the migration login: a member of asklog_owner that holds
#                    no privileges of its own (NOINHERIT), so it can change
#                    the schema only after `SET ROLE asklog_owner`, and every
#                    object it creates belongs to asklog_owner
#   asklog           the api's login: may connect to `asklog` only and read and
#                    write rows in its tables, but not change the schema
#
# No password is in git (deployment/README.md). A server set up before the
# migration login existed creates it by hand (deployment/SETUP.md, "Adding
# the migration login").
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  --set app_password="$ASKLOG_APP_PASSWORD" \
  --set migrator_password="$ASKLOG_MIGRATOR_PASSWORD" <<'SQL'
CREATE ROLE asklog_owner NOLOGIN;
CREATE ROLE asklog LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
  PASSWORD :'app_password';
CREATE ROLE asklog_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
  PASSWORD :'migrator_password' IN ROLE asklog_owner;

CREATE DATABASE asklog OWNER asklog_owner;
REVOKE ALL ON DATABASE asklog FROM PUBLIC;
GRANT CONNECT ON DATABASE asklog TO asklog, asklog_migrator;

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
