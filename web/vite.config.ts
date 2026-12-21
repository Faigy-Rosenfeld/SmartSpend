import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Dev only (ADR-0027 §3): same origin, so /api is proxied to the local server and no CORS is needed.
export const API_PROXY_TARGET = process.env.SMARTSPEND_API_URL ?? "http://localhost:3000";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": { target: API_PROXY_TARGET, changeOrigin: false } } },
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["test/setup.ts"],
  },
});
