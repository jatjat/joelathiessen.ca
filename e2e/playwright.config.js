import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  timeout: 90000,
  expect: { timeout: 20000 },
  // One robot at a time, so the simulation keeps its speed
  workers: 1,
  reporter: "list",
  use: {
    // Ends with a slash, so it can include a path prefix like a preview's
    baseURL: process.env.SITE_URL || "http://localhost:3000/",
    // The Chrome that's already installed
    channel: "chrome",
    viewport: { width: 1280, height: 900 },
    actionTimeout: 20000,
    screenshot: "only-on-failure"
  }
});
