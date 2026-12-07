import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // DATABASE_URL is emptied so a shell's own never reaches a test: a file
    // with a database gets its own from useTestDatabase (test/helpers/database.ts).
    env: { NODE_ENV: "test", DATABASE_URL: "" },
    // Tests create and migrate fresh databases; on a loaded machine that outlasts vitest's 5s default.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
