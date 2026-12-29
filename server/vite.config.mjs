import { defineConfig } from "vite";

export default defineConfig({
  build: {
    ssr: "src/server.ts",
    sourcemap: "inline",
    // The page's files are in dist too
    emptyOutDir: false,
    rolldownOptions: { output: { format: "cjs", entryFileNames: "server.bundle.js" } }
  }
});
