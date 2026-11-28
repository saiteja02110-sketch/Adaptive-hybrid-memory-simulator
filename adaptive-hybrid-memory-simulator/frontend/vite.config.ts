import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The C++ backend REST API runs on http://localhost:8080.
// All frontend calls go to "/api" and are proxied there during development.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8080",
    },
  },
});
