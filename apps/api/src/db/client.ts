/**
 * The Postgres connection.
 *
 * In the cluster the api gets libpq's standard variables (PGHOST, PGPORT,
 * PGDATABASE, PGUSER, PGPASSWORD; deployment/kubernetes/api/deployment.yaml),
 * which postgres.js reads on its own. DATABASE_URL, when set, wins. Local
 * development (no NODE_ENV, nothing set) falls back to the database
 * `pnpm db:start` runs, as the api's own login.
 */
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export type Db = PostgresJsDatabase<typeof schema>;

export const LOCAL_DATABASE_URL = "postgres://asklog@localhost:5022/asklog";

/** The URL to connect to, or undefined to use the PG* variables. */
export function databaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.PGHOST || process.env.NODE_ENV) return undefined;
  return LOCAL_DATABASE_URL;
}

export interface ConnectOptions {
  max?: number;
  /**
   * A role to switch to as each connection opens (the startup parameter
   * `role`), such as the schema owner for migrations. A login that may not
   * take it fails to connect, rather than running as itself.
   */
  role?: string;
}

export function connect(url: string | undefined, options: ConnectOptions = {}): { db: Db; sql: postgres.Sql } {
  const settings: postgres.Options<Record<string, postgres.PostgresType>> = {
    max: options.max ?? 5,
    idle_timeout: 30,
    connect_timeout: 10,
    onnotice: () => undefined,
    ...(options.role ? { connection: { role: options.role } } : {}),
  };
  const sql = url ? postgres(url, settings) : postgres(settings);
  return { db: drizzle(sql, { schema, casing: "snake_case" }), sql };
}

let current: { db: Db; sql: postgres.Sql } | undefined;

/** The shared connection pool, opened on first use. */
export function db(): Db {
  current ??= connect(databaseUrl());
  return current.db;
}

export async function closeDb(): Promise<void> {
  const closing = current;
  current = undefined;
  // Queries still running get five seconds before their connections close.
  await closing?.sql.end({ timeout: 5 });
}
