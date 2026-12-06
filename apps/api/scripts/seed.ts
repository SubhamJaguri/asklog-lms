/**
 * `pnpm db:seed`: replaces the local database's catalog with sample data
 * (./sample-data.ts), as the api's login. Refuses any database but the local
 * one `pnpm db:start` runs, so it can never touch a real one.
 */
import { LOCAL_DATABASE_URL, closeDb, databaseUrl, db } from "../src/db/client.js";
import { seed } from "./sample-data.js";

if (databaseUrl() !== LOCAL_DATABASE_URL) {
  console.error(`db:seed only writes to the local database (${LOCAL_DATABASE_URL}); unset DATABASE_URL and PG* variables.`);
  process.exit(1);
}
try {
  await seed(db());
  console.log("Seeded the local database with sample data.");
} finally {
  await closeDb();
}
