import { defineConfig } from "vite";

// The Cloudflare Worker only lets names like these through, see SITE_PATH in worker/index.js
function assetName({ names: [name] }) {
  if (name.endsWith(".css")) return "css/[name]-[hash:16].css";
  if (name === "pdf.worker.min.mjs") return "[hash:16].worker.js";
  return "[hash:16][extname]";
}

export default defineConfig({
  // Previews of the site are in a folder, /share/website/<branch>/
  base: "./",
  // The old socket.io client expects Node's name for it
  define: { global: "globalThis" },
  build: {
    rolldownOptions: {
      // React's libraries mark nearly every file with "use client", which means nothing here
      onwarn: (warning, warn) => warning.code === "MODULE_LEVEL_DIRECTIVE" || warn(warning),
      output: {
        hashCharacters: "hex",
        entryFileNames: "[name]-[hash:16].bundle.js",
        chunkFileNames: "[name]-[hash:16].bundle.js",
        assetFileNames: assetName
      }
    }
  },
  server: {
    host: true,
    port: 8080,
    proxy: {
      "/img": "http://localhost:3000",
      "/public": "http://localhost:3000",
      "/socket.io": { target: "http://localhost:3000", ws: true }
    }
  }
});
