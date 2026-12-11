import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const here = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig({
 root: resolve(here, "client"),
 plugins: [react()],
 envDir: resolve(here, "../.."),
 server: { host: "0.0.0.0", port: 5174, proxy: { "/app-api": "http://localhost:8788" } },
 build: { outDir: resolve(here, "../../dist/caja"), emptyOutDir: true },
});
