/**
 * A real, empty, migrated Postgres database for one test file, dropped after
 * it. Tests that touch storage never mock the database.
 *
 * Each database is set up as production's `asklog` is
 * (deployment/kubernetes/postgres/init-app-role.sh): owned by asklog_owner,
 * migrated by asklog_migrator switched to the owner, and used by the tests
 * as the api's login, `asklog`, which may only change rows.
 *
 * TEST_DATABASE_URL names a server and a database to connect to as a
 * superuser; it defaults to the local one `pnpm --filter @asklog-lms/api
 * db:start` runs, which already has the roles.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll } from "vitest";
import { closeDb } from "../../src/db/client.js";
import { runMigrations } from "../../src/db/migrate.js";

export const ADMIN_URL = process.env.TEST_DATABASE_URL || "postgres://postgres@localhost:5022/postgres";

export async function admin<T>(work: (sql: postgres.Sql) => Promise<T>, database?: string): Promise<T> {
  const url = new URL(ADMIN_URL);
  if (database) url.pathname = `/${database}`;
  const sql = postgres(url.toString(), { max: 1, onnotice: () => undefined, connect_timeout: 5 });
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

/** The test database's URL for one of its logins. */
export function testDatabaseUrl(name: string, login: "asklog" | "asklog_migrator"): string {
  const url = new URL(ADMIN_URL);
  url.username = login;
  url.password = "";
  url.pathname = `/${name}`;
  return url.toString();
}

/**
 * Creates the database and migrates it. DATABASE_URL points at it, as the
 * api's login, for the file's tests; returns the database's name.
 */
export function useTestDatabase(): { name: string } {
  const name = `asklog_test_${randomBytes(6).toString("hex")}`;
  const previous = process.env.DATABASE_URL;

  beforeAll(async () => {
    try {
      await admin(async (sql) => {
        await sql.unsafe(`create database ${name} owner asklog_owner`);
        await sql.unsafe(`revoke all on database ${name} from public`);
        await sql.unsafe(`grant connect on database ${name} to asklog, asklog_migrator`);
      });
    } catch (error) {
      throw new Error(
        `These tests need Postgres at ${ADMIN_URL} with production's roles. Start it with ` +
          "`pnpm --filter @asklog-lms/api db:start`, or point TEST_DATABASE_URL at one.",
        { cause: error },
      );
    }
    await admin((sql) => sql.unsafe(insideDatabaseSql()).simple(), name);
    await runMigrations(testDatabaseUrl(name, "asklog_migrator"), { role: "asklog_owner" });
    process.env.DATABASE_URL = testDatabaseUrl(name, "asklog");
  });

  afterAll(async () => {
    await closeDb();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    await admin((sql) => sql.unsafe(`drop database if exists ${name} with (force)`));
  });

  return { name };
}

/** What init-app-role.sh runs inside the `asklog` database (after `\connect asklog`): its schema grants. */
function insideDatabaseSql(): string {
  const script = readFileSync(
    new URL("../../../../deployment/kubernetes/postgres/init-app-role.sh", import.meta.url),
    "utf8",
  );
  const inside = /^\\connect asklog\n([\s\S]*?)^SQL$/m.exec(script)?.[1];
  if (!inside || /^\\|:'/m.test(inside)) {
    throw new Error("init-app-role.sh changed shape; update test/helpers/database.ts");
  }
  return inside;
}
