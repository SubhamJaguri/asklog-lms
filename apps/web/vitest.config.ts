import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The `@/` imports tsconfig.json maps for Next.
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  // tsconfig.json leaves JSX to Next; component tests need the React 17+ transform.
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    unstubEnvs: true,
    setupFiles: ["./test/setup.ts"],
    // `pnpm check` runs every package's tests at once, where one can take
    // several seconds under load.
    testTimeout: 15_000,
  },
});
