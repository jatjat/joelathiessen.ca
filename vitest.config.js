import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      // The Workers runtime doesn't support v8's coverage
      provider: "istanbul",
      // Looked for in each folder below: src in webapp and server, index.js in worker
      include: ["src/**/*.{ts,tsx}", "index.js"],
      exclude: ["**/*.d.ts"],
      thresholds: { statements: 99, branches: 99, functions: 99, lines: 99 }
    },
    // Each folder has its own vitest.config.mjs
    projects: [
      "webapp",
      "server",
      "worker",
      // Needs the built website to be running, see ci.yml
      { test: { name: "built", include: ["ci/**/*.test.js"] } }
    ]
  }
});
