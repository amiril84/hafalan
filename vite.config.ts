import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// SPA dibangun ke dist/client dan disajikan Worker sebagai static assets
// (lihat wrangler.jsonc). Saat `npm run dev`, /api diteruskan ke `wrangler dev`.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    proxy: {
      "/api": "http://localhost:8787",
    },
  },
});
