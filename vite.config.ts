import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Dev runs on its own port so it never collides with other local projects.
export const DEV_PORT = 4317;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: { port: DEV_PORT, strictPort: true },
  preview: { port: DEV_PORT + 1, strictPort: true },
});
