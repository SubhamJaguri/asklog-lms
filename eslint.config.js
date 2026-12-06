import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

/** Globals available to build scripts and config files that run in Node. */
const NODE_GLOBALS = {
  __dirname: "readonly",
  __filename: "readonly",
  Buffer: "readonly",
  console: "readonly",
  fetch: "readonly",
  process: "readonly",
  setTimeout: "readonly",
  URL: "readonly",
};

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/.next/**",
      "**/out/**",
      "**/node_modules/**",
      // Git worktrees nested in the repo by asklog; each is its own checkout.
      ".asklog/**",
      ".asklog-worktrees/**",
      "apps/web/next-env.d.ts",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // Tooling that runs in Node, not in an app bundle.
    files: ["**/*.cjs", "**/*.mjs", "**/*.config.js"],
    languageOptions: { globals: NODE_GLOBALS },
  },
);
