import { defineConfig } from "@playwright/test";

const PORT = "3102";

// Compares each page with its picture in the looks folder. The site runs without kaly2, so
// that the map stays empty and the pages always look the same
export default defineConfig({
  testMatch: "looks.spec.js",
  snapshotPathTemplate: "looks/{arg}-{projectName}{ext}",
  reporter: "list",
  webServer: process.env.SITE_URL
    ? undefined
    : { command: "npm run site", cwd: "..", port: Number(PORT), env: { PORT, KALY2_ADDR: "http://127.0.0.1:9" } },
  use: {
    baseURL: process.env.SITE_URL || `http://localhost:${PORT}/`,
    // The Chrome that's already installed
    channel: "chrome"
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 900 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 } } }
  ]
});
