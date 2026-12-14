import { defineConfig } from "vite";

const backend = process.env.ASHEN_BACKEND_URL || "http://127.0.0.1:8000";

export default defineConfig({
  server: {
    proxy: {
      "/api": { target: backend },
      "/ws": { target: backend, ws: true },
    },
  },
});
