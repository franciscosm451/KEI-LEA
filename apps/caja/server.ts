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
  const env = c.env ?? process.env;
  return createSupabaseAdmin({
    SUPABASE_URL: env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY,
  }) as any;
};

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const IMAGE_MAX = 5 * 1024 * 1024;

type Staff = { email: string; user_id: string; name: string | null; role: "admin" | "staff" };

async function getStaff(c: any): Promise<Staff | null> {
  const u = await auth(c).user();
  if (!u) return null;
  const db = admin(c);
  const { data: linked, error } = await db.from("staff_members")
    .select("email,user_id,supabase_user_id,name,role")
    .eq("supabase_user_id", u.id).maybeSingle();
  if (error) throw error;
  if (linked) return { email: linked.email, user_id: u.id, name: linked.name, role: linked.role };

  // Vincula el registro preexistente por correo confirmado; no usa user_metadata para autorizar.
  const { data: byEmail, error: linkError } = await db.from("staff_members")
    .update({ supabase_user_id: u.id, ...(u.name ? { name: u.name } : {}) })
    .ilike("email", u.email).is("supabase_user_id", null)
    .select("email,user_id,supabase_user_id,name,role").maybeSingle();
  if (linkError) throw linkError;
  return byEmail
    ? { email: byEmail.email, user_id: u.id, name: byEmail.name, role: byEmail.role }
    : null;
}

const NO = (c: any) => c.json({ error: "No tienes acceso a esta acción" }, 403);
const errorMessage = (error: any) => String(error?.message ?? "");

app.get("/app-api/access", async (c) => {
  const s = await getStaff(c);
  return c.json({ role: s?.role ?? null });
});

// ---- Clientes ----
app.get("/app-api/customers", async (c) => {
  const s = await getStaff(c);
  if (!s) return NO(c);
  const q = (c.req.query("q") ?? "").trim();
  if (q.length < 2) return c.json([]);
  const db = admin(c);
  const escaped = q.replace(/[%,().*]/g, " ");
  const { data, error } = await db.from("customers")
    .select("id,name,email,code").or(`code.ilike.${escaped},name.ilike.%${escaped}%,email.ilike.%${escaped}%`)
    .limit(20);
  if (error) throw error;
  const ids = (data ?? []).map((row: any) => row.id);
  const { data: summaries, error: summaryError } = ids.length
    ? await db.rpc("kei_customer_summaries", { p_customer_ids: ids })
    : { data: [], error: null };
  if (summaryError) throw summaryError;
  const balances = new Map<string, number>((summaries ?? []).map((row: any) => [row.customer_id, row.balance]));
  return c.json((data ?? []).map((row: any) => ({ ...row, balance: balances.get(row.id) ?? 0 }))
    .sort((a: any, b: any) => Number(b.code.toUpperCase() === q.toUpperCase()) - Number(a.code.toUpperCase() === q.toUpperCase())));
});

app.get("/app-api/customers/recent", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const db = admin(c);
  const { data, error } = await db.from("customers").select("id,name,email,code,created_at")
    .order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  const ids = (data ?? []).map((row: any) => row.id);
  const { data: summaries, error: summaryError } = ids.length
    ? await db.rpc("kei_customer_summaries", { p_customer_ids: ids })
    : { data: [], error: null };
  if (summaryError) throw summaryError;
  const totals = new Map<string, any>((summaries ?? []).map((row: any) => [row.customer_id, {
    balance: row.balance, last_visit: row.last_activity,
  }]));
  return c.json((data ?? []).map((row: any) => ({ ...row, ...(totals.get(row.id) ?? { balance: 0, last_visit: null }) })));
});

app.get("/app-api/customers/:id", async (c) => {
  const s = await getStaff(c);
  if (!s) return NO(c);
  const db = admin(c);
  const id = c.req.param("id");
  const [{ data: customer, error }, { data: events, error: eventError }, { data: rewards, error: rewardError }] = await Promise.all([
    db.from("customers").select("id,name,email,code").eq("id", id).maybeSingle(),
    db.from("stamp_events").select("id,kind,amount,reward_name,created_at").eq("customer_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(10),
    db.from("rewards").select("id,name,description,stamps_cost,image_key").eq("active", true).order("stamps_cost").order("id"),
  ]);
  if (error) throw error;
  if (eventError) throw eventError;
  if (rewardError) throw rewardError;
  if (!customer) return c.json({ error: "No se encontró al cliente" }, 404);
  const { data: balance, error: balanceError } = await db.rpc("kei_customer_balance", { p_customer_id: id });
  if (balanceError) throw balanceError;
  return c.json({ customer, balance: balance ?? 0, events: events ?? [], rewards: rewards ?? [] });
});

app.put("/app-api/customers/:id", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const body = await c.req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase() || null;
  if (!name || name.length > 120) return c.json({ error: "El nombre es obligatorio y debe tener máximo 120 caracteres" }, 400);
  if (email && (email.length > 254 || !/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email))) {
    return c.json({ error: "Escribe un correo válido" }, 400);
  }
  const db = admin(c);
  const { data, error } = await db.from("customers").update({ name, email })
    .eq("id", c.req.param("id")).select("id").maybeSingle();
  if (error) {
    if (error.code === "23505") return c.json({ error: "Ese correo ya está registrado en otro cliente" }, 409);
    throw error;
  }
  if (!data) return c.json({ error: "No se encontró al cliente" }, 404);
  return c.json({ ok: true });
});

app.post("/app-api/stamp", async (c) => {
  const s = await getStaff(c);
  if (!s) return NO(c);
  const body = await c.req.json().catch(() => ({}));
  const n = Math.round(Number(body.amount));
  if (!Number.isFinite(n) || n < 1 || n > 10) return c.json({ error: "Cantidad de sellos inválida" }, 400);
  const { error } = await admin(c).rpc("kei_add_stamp", {
    p_customer_id: String(body.customerId ?? ""), p_amount: n, p_staff_user_id: s.user_id,
  });
  if (error) return c.json({ error: errorMessage(error).includes("CUSTOMER_NOT_FOUND") ? "No se encontró al cliente" : "No se pudo registrar el movimiento" }, 400);
  return c.json({ ok: true });
});

app.post("/app-api/redeem", async (c) => {
  const s = await getStaff(c);
  if (!s) return NO(c);
  const body = await c.req.json().catch(() => ({}));
  const rewardId = String(body.rewardId ?? "");
  if (!/^\d+$/.test(rewardId)) return c.json({ error: "Premio inválido" }, 400);
  const { error } = await admin(c).rpc("kei_redeem_reward", {
    p_customer_id: String(body.customerId ?? ""), p_reward_id: rewardId, p_staff_user_id: s.user_id,
  });
  if (error) {
    const message = errorMessage(error);
    if (message.includes("INSUFFICIENT_STAMPS")) return c.json({ error: "No le alcanzan los sellos para ese premio" }, 400);
    if (message.includes("REWARD_NOT_AVAILABLE")) return c.json({ error: "El premio ya no está disponible" }, 400);
    return c.json({ error: "No se pudo realizar el canje" }, 400);
  }
  return c.json({ ok: true });
});

app.post("/app-api/undo", async (c) => {
  const s = await getStaff(c);
  if (!s) return NO(c);
  const body = await c.req.json().catch(() => ({}));
  const { error } = await admin(c).rpc("kei_undo_last_event", { p_customer_id: String(body.customerId ?? "") });
  if (error) return c.json({ error: "Solo se puede deshacer el último movimiento de los últimos 30 minutos" }, 400);
  return c.json({ ok: true });
});

// ---- QR de visita: código de un solo uso que vence en 3 minutos ----
app.post("/app-api/visit-code", async (c) => {
  const s = await getStaff(c);
  if (!s) return NO(c);
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
  const { data, error } = await admin(c).rpc("kei_create_visit_code", {
    p_token: token, p_staff_user_id: s.user_id,
  });
  if (error) throw error;
  return c.json({ token, expiresAt: data });
});

// ---- Premios (solo administración) ----
app.get("/app-api/rewards", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const { data, error } = await admin(c).from("rewards")
    .select("id,name,description,stamps_cost,active,image_key").order("stamps_cost").order("id");
  if (error) throw error;
  return c.json(data ?? []);
});

function rewardFields(b: any) {
  const name = String(b.name ?? "").trim();
  const description = String(b.description ?? "").trim() || null;
  const cost = Math.round(Number(b.stampsCost));
  const imageKey = b.imageKey ? String(b.imageKey) : null;
  if (!name) return { error: "Escribe el nombre del premio" } as const;
  if (!Number.isFinite(cost) || cost < 1 || cost > 100) return { error: "Los sellos deben ser entre 1 y 100" } as const;
  return { name, description, cost, active: b.active !== false, imageKey } as const;
}

app.post("/app-api/rewards", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const f = rewardFields(await c.req.json());
  if ("error" in f) return c.json({ error: f.error }, 400);
  const { error } = await admin(c).from("rewards").insert({
    name: f.name, description: f.description, stamps_cost: f.cost, active: f.active, image_key: f.imageKey,
  });
  if (error) throw error;
  return c.json({ ok: true });
});

app.put("/app-api/rewards/:id", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const f = rewardFields(await c.req.json());
  if ("error" in f) return c.json({ error: f.error }, 400);
  const { error } = await admin(c).from("rewards").update({
    name: f.name, description: f.description, stamps_cost: f.cost, active: f.active,
    image_key: f.imageKey, updated_at: new Date().toISOString(),
  }).eq("id", c.req.param("id"));
  if (error) throw error;
  return c.json({ ok: true });
});

app.delete("/app-api/rewards/:id", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const { error } = await admin(c).from("rewards").delete().eq("id", c.req.param("id"));
  if (error) throw error;
  return c.json({ ok: true });
});

// ---- Imágenes de premios en Supabase Storage privado ----
app.post("/app-api/files", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const type = (c.req.header("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.has(type)) return c.json({ error: "Solo se aceptan imágenes JPG, PNG, WEBP o GIF" }, 415);
  const length = Number(c.req.header("Content-Length") ?? 0);
  if (!(length > 0) || length > IMAGE_MAX) return c.json({ error: "La imagen debe pesar menos de 5 MB" }, 413);
  const body = await c.req.arrayBuffer();
  if (!body.byteLength || body.byteLength > IMAGE_MAX) return c.json({ error: "La imagen debe pesar menos de 5 MB" }, 413);
  let name = "imagen";
  try { name = decodeURIComponent(c.req.header("X-File-Name") ?? "imagen").slice(0, 200); } catch {}
  const key = crypto.randomUUID();
  const db = admin(c);
  const { error: uploadError } = await db.storage.from("kei-lea-rewards").upload(key, body, {
    contentType: type, upsert: false,
  });
  if (uploadError) throw uploadError;
  const u = await auth(c).user();
  const { error: insertError } = await db.from("files").insert({
    key, owner_id: u?.id ?? null, name, content_type: type, byte_size: body.byteLength,
  });
  if (insertError) {
    await db.storage.from("kei-lea-rewards").remove([key]);
    throw insertError;
  }
  return c.json({ key });
});

app.get("/app-api/files/:key", async (c) => {
  const user = await auth(c).user();
  if (!user) return c.json({ error: "Inicia sesión" }, 401);
  const db = admin(c);
  const key = c.req.param("key");
  const [{ data: customerLink, error: linkError }, { data: staffOwner, error: staffOwnerError }] = await Promise.all([
    db.from("account_links").select("customer_id").eq("supabase_user_id", user.id).maybeSingle(),
    db.from("staff_members").select("user_id").eq("supabase_user_id", user.id).maybeSingle(),
  ]);
  if (linkError) throw linkError;
  if (staffOwnerError) throw staffOwnerError;
  const ownerIds = [user.id, ...(customerLink?.customer_id ? [customerLink.customer_id] : []), ...(staffOwner?.user_id ? [staffOwner.user_id] : [])];
  const [{ data: file, error }, { data: reward, error: rewardError }, { data: owned, error: ownedError }] = await Promise.all([
    db.from("files").select("*").eq("key", key).maybeSingle(),
    db.from("rewards").select("id").eq("image_key", key).eq("active", true).limit(1).maybeSingle(),
    db.from("files").select("key").eq("key", key).in("owner_id", ownerIds).maybeSingle(),
  ]);
  if (error) throw error;
  if (rewardError) throw rewardError;
  if (ownedError) throw ownedError;
  if (!file || (!reward && !owned)) return c.json({ error: "Not found" }, 404);
  const { data: blob, error: storageError } = await db.storage.from("kei-lea-rewards").download(key);
  if (storageError || !blob) return c.json({ error: "Not found" }, 404);
  return new Response(blob, { headers: {
    "Content-Type": file.content_type,
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cache-Control": "private, max-age=300",
  } });
});

// ---- Personal (solo administración) ----
app.get("/app-api/staff", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const { data, error } = await admin(c).from("staff_members")
    .select("email,name,role,user_id,supabase_user_id").order("role").order("email");
  if (error) throw error;
  return c.json((data ?? []).map((row: any) => ({
    email: row.email, name: row.name, role: row.role,
    joined: Boolean(row.supabase_user_id),
  })));
});

app.post("/app-api/staff", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const b = await c.req.json();
  const email = String(b.email ?? "").trim().toLowerCase();
  const role = b.role === "admin" ? "admin" : "staff";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return c.json({ error: "Escribe un correo válido" }, 400);
  const { error } = await admin(c).from("staff_members").upsert({ email, role }, { onConflict: "email" });
  if (error) throw error;
  return c.json({ ok: true });
});

app.delete("/app-api/staff", async (c) => {
  const s = await getStaff(c);
  if (s?.role !== "admin") return NO(c);
  const email = (c.req.query("email") ?? "").toLowerCase();
  if (email === s.email.toLowerCase()) return c.json({ error: "No puedes quitarte a ti mismo" }, 400);
  const { error } = await admin(c).from("staff_members").delete().eq("email", email);
  if (error) throw error;
  return c.json({ ok: true });
});


const WEB_ROOTS = [
  resolve(process.cwd(), "public"),
  resolve(process.cwd(), "apps/caja/public"),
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
