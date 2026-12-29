import { defineProject } from "vitest/config";

export default defineProject({
  test: { name: "webapp", include: ["__tests__/**/*.test.ts"] }
});
