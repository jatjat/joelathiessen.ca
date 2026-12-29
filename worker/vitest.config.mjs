import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineProject } from "vitest/config";

export default defineProject({
  plugins: [
    cloudflareTest({
      main: "./index.js",
      miniflare: {
        compatibilityDate: "2026-09-30",
        bindings: {
          SITE_KEY: "site-key",
          SHARE_CODE: "share-code",
          PROD_ORIGIN: "https://prod.test",
          PREVIEW_ORIGIN: "https://{tag}.preview.test",
          OTHER_ORIGIN: "https://other.test"
        }
      }
    })
  ],
  test: { name: "worker", include: ["__tests__/**/*.test.js"] }
});
