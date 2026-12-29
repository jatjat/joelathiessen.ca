import { playwright } from "@vitest/browser-playwright";
import { defineProject } from "vitest/config";

export default defineProject({
  resolve: {
    // Only webpack can load pdfjs-dist/webpack
    alias: { "pdfjs-dist/webpack": new URL("__tests__/pdfjs.js", import.meta.url).pathname },
    // The tests use the page's React, not the newer one in the top folder
    dedupe: ["react", "react-dom"]
  },
  test: {
    name: "webapp",
    include: ["__tests__/**/*.test.{ts,tsx}"],
    browser: {
      enabled: true,
      headless: true,
      // Wide enough that the top bar shows its links
      viewport: { width: 1280, height: 800 },
      // The Chrome that's already installed
      provider: playwright({ launchOptions: { channel: "chrome" } }),
      instances: [{ browser: "chromium" }]
    }
  }
});
