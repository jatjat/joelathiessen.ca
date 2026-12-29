import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "webapp",
      // Needs the built website to be running, see ci.yml
      { test: { name: "built", include: ["ci/**/*.test.js"] } }
    ]
  }
});
