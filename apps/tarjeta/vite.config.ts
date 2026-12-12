import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
const here = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig({
 root: resolve(here, "client"),
 plugins: [react()],
 css: { postcss: { plugins: [tailwindcss({ config: resolve(here, "../../tailwind.config.cjs") }), autoprefixer()] } },
 envDir: resolve(here, "../.."),
 server: { host: "0.0.0.0", port: 5173, proxy: { "/app-api": "http://localhost:8787" } },
 build: { outDir: resolve(here, "public"), emptyOutDir: true },
});
