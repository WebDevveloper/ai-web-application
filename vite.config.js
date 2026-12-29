import process from "node:process";
import { renderProxy } from "./scripts/netlify-api.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  define: renderProxy(process.env) ? { "import.meta.env.VITE_API_URL": '""' } : {},
  plugins: [react(), tailwindcss()],
});
