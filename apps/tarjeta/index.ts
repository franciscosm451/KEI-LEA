import "dotenv/config";
import { serve } from "@hono/node-server";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import app from "./server";

const bindings = {
 SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "",
 SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
 SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? "",
};
const root = resolve(process.cwd(), "dist/tarjeta");
const mime: Record<string,string> = {
 ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",
 ".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",
 ".gif":"image/gif",".ico":"image/x-icon",".woff2":"font/woff2"
};
async function handler(request: Request): Promise<Response> {
 const url = new URL(request.url);
 if (url.pathname === "/app-api" || url.pathname.startsWith("/app-api/")) return app.fetch(request, bindings);
 let filePath: string;
 try { filePath = resolve(root, "." + decodeURIComponent(url.pathname)); }
 catch { return new Response("Bad request", { status: 400 }); }
 if (filePath !== root && !filePath.startsWith(root + sep)) return new Response("Forbidden", { status: 403 });
 try {
  const bytes = await readFile(filePath);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": mime[extname(filePath)] ?? "application/octet-stream", "X-Content-Type-Options":"nosniff" } });
 } catch {
  try {
   const bytes = await readFile(resolve(root,"index.html"));
   return new Response(new Uint8Array(bytes), { headers: { "Content-Type":"text/html; charset=utf-8", "X-Content-Type-Options":"nosniff" } });
  } catch { return new Response("Frontend no compilado. Ejecuta npm run build:tarjeta.", { status: 503 }); }
 }
}
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: handler, port, hostname: "0.0.0.0" });
console.log(`KEI-LEA tarjeta escuchando en ${port}`);
