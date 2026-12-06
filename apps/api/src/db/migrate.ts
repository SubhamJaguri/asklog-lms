/**
 * Applies pending migrations from `apps/api/drizzle`, then exits.
 *
 *   pnpm --filter @asklog-lms/api db:migrate   (development, via tsx)
 *   node dist/db/migrate.js                    (the api pod's `migrate` init container)
 *
 * It connects as a login that may switch to the schema owner, and does
 * (MIGRATION_ROLE, default `asklog_owner`), so every table belongs to the
 * owner and the api's own login keeps rows only (deployment/README.md,
 * "Postgres"). Locally that login is `asklog_migrator` too.
 *
 * Migrations run in one transaction, so a failed one leaves the schema as it
 * was. Only one migrator may run at a time.
 */
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { LOCAL_DATABASE_URL, connect, databaseUrl } from "./client.js";

/** `drizzle/` sits two levels above both `src/db/migrate.ts` and `dist/db/migrate.js`. */
export const MIGRATIONS_FOLDER = fileURLToPath(new URL("../../drizzle", import.meta.url));

/** Where drizzle keeps its history: a schema the api's login cannot read (it is granted `public` only). */
const MIGRATIONS_SCHEMA = "migrations";

export const LOCAL_MIGRATOR_URL = "postgres://asklog_migrator@localhost:5022/asklog";

/** An arbitrary, fixed key for the advisory lock migrations hold. */
const MIGRATION_LOCK = 7_310_455_120;

export async function runMigrations(
  url: string | undefined,
  options: { role?: string; migrationsFolder?: string } = {},
): Promise<void> {
  // One connection, so the lock and the migrations share a session.
  const { db, sql } = connect(url, { max: 1, role: options.role });
  try {
    // Two pods starting together: the second waits, then finds nothing to do.
    await sql`select pg_advisory_lock(${MIGRATION_LOCK})`;
    await migrate(db, {
      migrationsFolder: options.migrationsFolder ?? MIGRATIONS_FOLDER,
      migrationsSchema: MIGRATIONS_SCHEMA,
    });
  } finally {
    // Closing the session releases the lock.
    await sql.end();
  }
}

/**
 * What the init container runs. k3s applies the database's NetworkPolicy a
 * few seconds after a pod starts, so connection failures are retried for up
 * to MIGRATION_CONNECT_TIMEOUT_MS (60 s); anything else, such as a wrong
 * password or role, fails at once.
 */
export async function migrateFromEnvironment(log: (message: string) => void = console.log): Promise<void> {
  // As the api's own connection (./client.ts), but locally as the migration login.
  const url = databaseUrl() === LOCAL_DATABASE_URL ? LOCAL_MIGRATOR_URL : databaseUrl();
  const role = process.env.MIGRATION_ROLE ?? "asklog_owner";
  const deadline = Date.now() + Number(process.env.MIGRATION_CONNECT_TIMEOUT_MS ?? 60_000);
  for (;;) {
    try {
      await runMigrations(url, { role });
      break;
    } catch (error) {
      if (!isConnectionError(error) || Date.now() >= deadline) throw error;
      log(`[migrate] waiting for the database: ${describe(error)}`);
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  }
  log("[migrate] database is up to date");
}

const CONNECTION_ERRORS = ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH", "ENOTFOUND", "EAI_AGAIN", "CONNECT_TIMEOUT", "57P03"];

/** Network errors, and Postgres still starting up; not a refusal to let this login in. */
function isConnectionError(error: unknown): boolean {
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && CONNECTION_ERRORS.includes(code);
}

function describe(error: unknown): string {
  const { message, code } = error as { message?: string; code?: string };
  return message || code || String(error);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  migrateFromEnvironment().catch((error: unknown) => {
    console.error("[migrate] failed:", error);
    process.exit(1);
  });
}
