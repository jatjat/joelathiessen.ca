import { defineConfig } from "@playwright/test";

export default defineConfig({
  testMatch: "website.spec.js",
  timeout: 90000,
  expect: { timeout: 20000 },
  // One robot at a time, so the simulation keeps its speed
  workers: 1,
  reporter: "list",
  // Without an address, start the whole site here, see the top folder's package.json
  webServer: process.env.SITE_URL ? undefined : [
    { name: "kaly2", command: "npm run kaly2", cwd: "..", port: 50051, reuseExistingServer: true, timeout: 300000 },
    { name: "website", command: "npm run site", cwd: "..", port: 3000, timeout: 60000 }
  ],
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
