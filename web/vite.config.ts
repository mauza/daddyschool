import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// In dev, proxy PocketBase's API + admin to a locally running instance
// (default :8090). In prod the SPA is served by PocketBase itself from
// pb_public, so the client uses same-origin requests.
const PB = process.env.VITE_PB_PROXY || "http://127.0.0.1:8090";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": { target: PB, changeOrigin: true },
      "/_": { target: PB, changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
  },
});
