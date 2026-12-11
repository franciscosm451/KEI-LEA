import "dotenv/config";
import { serve } from "@hono/node-server";
import app from "./server";
const bindings = {
 SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "",
 SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
 SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? "",
};
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: (request) => app.fetch(request, bindings), port, hostname: "0.0.0.0" });
console.log(`KEI-LEA Tarjeta API escuchando en ${port}`);
