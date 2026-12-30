import { defineConfig } from "vite"
export default defineConfig({
  base: "./",
  build: { target: "es2020", chunkSizeWarningLimit: 750 },
  server: { host: "127.0.0.1", strictPort: true },
  optimizeDeps: { entries: ["index.html", "tools/view.html"] },
})
