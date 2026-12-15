import { Hono } from "hono";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { createSupabaseAdmin } from "../shared/supabase-server.js";
import { auth } from "./auth.js";

type Env = { Bindings: {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_SECRET_KEY: string;
} };
const app = new Hono<Env>();

const admin = (c: any): any => {
  // Vercel's Node runtime may provide an empty Hono c.env object.
  // Fall back per variable to process.env, including the server-only secret.
  return createSupabaseAdmin({
    SUPABASE_URL: c.env?.SUPABASE_URL || process.env.SUPABASE_URL || "",
    SUPABASE_PUBLISHABLE_KEY: c.env?.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "",
    SUPABASE_SECRET_KEY: c.env?.SUPABASE_SECRET_KEY || process.env.SUPABASE_SECRET_KEY || "",
  }) as any;
};

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newCode() {
  let s = "";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return s;
}

async function customerIdForUser(db: ReturnType<typeof admin>, userId: string) {
  const { data, error } = await db.from("account_links")
    .select("customer_id").eq("supabase_user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.customer_id ?? null;
}

app.get("/app-api/card", async (c) => {
  const u = await auth(c).user();
  if (!u) return c.json({ customer: null, balance: 0, rewards: [], events: [] });
  const db = admin(c);
  const customerId = await customerIdForUser(db, u.id);
  const { data: rewards, error: rewardsError } = await db.from("rewards")
    .select("id,name,description,stamps_cost,image_key")
    .eq("active", true).order("stamps_cost").order("id");
  if (rewardsError) throw rewardsError;
  if (!customerId) return c.json({ customer: null, balance: 0, rewards: rewards ?? [], events: [] });

  const [{ data: customer, error: customerError }, { data: events, error: eventsError }] = await Promise.all([
    db.from("customers").select("id,name,code").eq("id", customerId).maybeSingle(),
    db.from("stamp_events").select("id,kind,amount,reward_name,created_at")
      .eq("customer_id", customerId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(15),
  ]);
  if (customerError) throw customerError;
  if (eventsError) throw eventsError;
  const { data: balance, error: balanceError } = await db.rpc("kei_customer_balance", { p_customer_id: customerId });
  if (balanceError) throw balanceError;
  return c.json({ customer, balance: balance ?? 0, rewards: rewards ?? [], events: events ?? [] });
});

app.post("/app-api/join", async (c) => {
  const u = await auth(c).user();
  if (!u) return c.json({ error: "No pudimos validar tu sesión. Cierra sesión y vuelve a entrar." }, 401);
  const db = admin(c);
  const { error } = await db.rpc("kei_resolve_customer", {
    p_user_id: u.id,
    p_email: u.email,
    p_name: u.name,
    p_new_code: newCode(),
  });
  if (error) {
    if (error.message.includes("EMAIL_MATCHES_MULTIPLE_CUSTOMERS")) {
      return c.json({ error: "Tu correo aparece en más de una tarjeta. Contacta al personal para vincularla sin perder tu historial." }, 409);
    }
    throw error;
  }
  return c.json({ ok: true });
});

// El procedimiento SQL bloquea la tarjeta, valida el cooldown y reclama el QR en una sola transacción.
app.post("/app-api/visit", async (c) => {
  const u = await auth(c).user();
  if (!u) return c.json({ error: "Inicia sesión para registrar tu visita" }, 401);
  const body = await c.req.json().catch(() => ({}));
  const token = String(body.token ?? "").trim().replace(/^VISITA:/, "");
  if (!/^[a-f0-9]{32}$/.test(token)) return c.json({ error: "Este QR no es válido" }, 400);

  const db = admin(c);
  const customerId = await customerIdForUser(db, u.id);
  if (!customerId) return c.json({ error: "Primero abre tu tarjeta para crearla" }, 400);
  const { error } = await db.rpc("kei_register_visit", { p_customer_id: customerId, p_token: token });
  if (error) {
    if (error.message.includes("VISIT_COOLDOWN")) return c.json({ error: "Ya registraste una visita hace poco. ¡Nos vemos pronto!" }, 400);
    return c.json({ error: "Este QR ya venció o ya se usó. Pide uno nuevo en caja." }, 400);
  }
  return c.json({ ok: true });
});

// Imágenes privadas: solo clientes autenticados y archivos propios o ligados a premios activos.
app.get("/app-api/files/:key", async (c) => {
  const user = await auth(c).user();
  if (!user) return c.json({ error: "Inicia sesión" }, 401);
  const db = admin(c);
  const key = c.req.param("key");
  const { data: file, error } = await db.from("files").select("*").eq("key", key).maybeSingle();
  if (error) throw error;
  if (!file) return c.json({ error: "Not found" }, 404);

  const customerId = await customerIdForUser(db, user.id);
  const { data: staffOwner, error: staffOwnerError } = await db.from("staff_members")
    .select("user_id").eq("supabase_user_id", user.id).maybeSingle();
  if (staffOwnerError) throw staffOwnerError;
  const ownerIds = [user.id, ...(customerId ? [customerId] : []), ...(staffOwner?.user_id ? [staffOwner.user_id] : [])];
  const [{ data: owned }, { data: reward }] = await Promise.all([
    db.from("files").select("key").eq("key", key).in("owner_id", ownerIds).maybeSingle(),
    db.from("rewards").select("id").eq("image_key", key).eq("active", true).limit(1).maybeSingle(),
  ]);
  if (!owned && !reward) return c.json({ error: "Not found" }, 404);

  const { data: blob, error: storageError } = await db.storage.from("kei-lea-rewards").download(key);
  if (storageError || !blob) return c.json({ error: "Not found" }, 404);
  return new Response(blob, {
    headers: {
      "Content-Type": file.content_type,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, max-age=300",
    },
  });
});


const WEB_ROOTS = [
  // Vite builds the customer app into apps/tarjeta/client/public.
  // Include both monorepo-root and Vercel-root working-directory layouts.
  resolve(process.cwd(), "client/public"),
  resolve(process.cwd(), "apps/tarjeta/client/public"),
  resolve(new URL(".", import.meta.url).pathname, "client/public"),
  resolve(process.cwd(), "public"),
  resolve(process.cwd(), "apps/tarjeta/public"),
  resolve(new URL(".", import.meta.url).pathname, "public"),
];
const WEB_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".gif": "image/gif", ".ico": "image/x-icon", ".woff2": "font/woff2",
};
app.get("*", async (c) => {
  const pathname = new URL(c.req.url).pathname;
  if (pathname === "/app-api" || pathname.startsWith("/app-api/")) return c.notFound();
  let decoded: string;
  try { decoded = decodeURIComponent(pathname); }
  catch { return c.text("Bad request", 400); }
  for (const root of WEB_ROOTS) {
    const requested = resolve(root, "." + decoded);
    if (requested !== root && !requested.startsWith(root + sep)) continue;
    try {
      const file = await readFile(requested);
      return new Response(new Uint8Array(file), {
        headers: { "Content-Type": WEB_MIME[extname(requested)] ?? "application/octet-stream", "X-Content-Type-Options": "nosniff" },
      });
    } catch {}
  }
  {
    for (const root of WEB_ROOTS) {
      try {
        const index = await readFile(resolve(root, "index.html"));
        return new Response(new Uint8Array(index), {
          headers: { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff" },
        });
      } catch {}
    }
    return c.text("Frontend no disponible", 503);
  }
});

export default app;
