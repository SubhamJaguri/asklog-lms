import { defineConfig } from "drizzle-kit";

// `db:generate` diffs src/db/schema.ts against the committed migrations and
// writes the next one; it never connects to a database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  casing: "snake_case",
});
