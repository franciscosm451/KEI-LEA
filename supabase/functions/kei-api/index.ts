import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const PUBLISHABLE = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}")["default"] ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SECRET = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}")["default"] ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BUCKET = "kei-lea-rewards";
const IMAGE_MAX = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const admin = createClient(SUPABASE_URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-file-name",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
function fail(message: string, status = 400) { return json({ error: message }, status); }
function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, b => ALPHABET[b % ALPHABET.length]).join("");
}
function errorText(error: any) { return String(error?.message ?? ""); }
function isAdmin(staff: any) { return staff?.role === "admin"; }
function normalizeMexicanPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return "+52" + digits;
  if (digits.length === 12 && digits.startsWith("52")) return "+" + digits;
  return value.trim();
}
function phoneAuthEmail(value: string) {
  const digits = normalizeMexicanPhone(value).replace(/\D/g, "");
  return `celular-${digits}@clientes.kei-lea.invalid`;
}

async function currentUser(req: Request) {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || !SECRET || !SUPABASE_URL) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user || (!data.user.email && !data.user.phone)) return null;
  const user = data.user;
  const meta = user.user_metadata ?? {};
  return {
    id: user.id,
    email: user.email?.trim().toLowerCase() ?? null,
    phone: user.phone ?? null,
    name: typeof meta.full_name === "string" ? meta.full_name :
      typeof meta.name === "string" ? meta.name : null,
  };
}
async function getStaff(user: any) {
  if (!user) return null;
  const { data: linked, error } = await admin.from("staff_members")
    .select("email,user_id,supabase_user_id,name,role")
    .eq("supabase_user_id", user.id).maybeSingle();
  if (error) throw error;
  if (linked) return { email: linked.email, user_id: user.id, name: linked.name, role: linked.role };
  if (!user.email) return null;
  const { data: byEmail, error: linkError } = await admin.from("staff_members")
    .update({ supabase_user_id: user.id, ...(user.name ? { name: user.name } : {}) })
    .ilike("email", user.email).is("supabase_user_id", null)
    .select("email,user_id,supabase_user_id,name,role").maybeSingle();
  if (linkError) throw linkError;
  return byEmail ? { email: byEmail.email, user_id: user.id, name: byEmail.name, role: byEmail.role } : null;
}
async function customerIdForUser(userId: string) {
  const { data, error } = await admin.from("account_links")
    .select("customer_id").eq("supabase_user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.customer_id ?? null;
}
async function bodyJson(req: Request) {
  try { return await req.json(); } catch { return {}; }
}
function noAccess() { return fail("No tienes acceso a esta acción", 403); }

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!SUPABASE_URL || !SECRET || !PUBLISHABLE) return fail("La API no está configurada en Supabase.", 503);

  const url = new URL(req.url);
  let path = url.pathname;
  const marker = "/kei-api";
  const markerAt = path.indexOf(marker);
  if (markerAt >= 0) path = path.slice(markerAt + marker.length) || "/";
  if (!path.startsWith("/")) path = "/" + path;
  const method = req.method.toUpperCase();

  try {
    const user = await currentUser(req);
    const staff = await getStaff(user);
    const isCustomerRoute = path === "/app-api/join" || path === "/app-api/visit" || path === "/app-api/profile/avatar" || path.startsWith("/app-api/files/");
    if (path === "/app-api/staff-login-email" && method === "POST") {
      const body = await bodyJson(req);
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return fail("Escribe un correo válido.");
      const { data: staffRow, error: staffError } = await admin.from("staff_members")
        .select("email,supabase_user_id").ilike("email", email).maybeSingle();
      if (staffError) throw staffError;
      if (!staffRow?.supabase_user_id) return json({ email });
      const { data: authData, error: authError } = await admin.auth.admin.getUserById(staffRow.supabase_user_id);
      if (authError) throw authError;
      const authEmail = authData.user?.email?.trim().toLowerCase();
      return json({ email: authEmail || staffRow.email.trim().toLowerCase() });
    }
    if (path === "/app-api/register" && method === "POST") {
      const b = await bodyJson(req);
      const name = String(b.name ?? "").trim();
      const nickname = String(b.nickname ?? "").trim();
      const rawPhone = String(b.phone ?? "").trim();
      const phone = normalizeMexicanPhone(rawPhone);
      const password = String(b.password ?? "");
      if (name.length < 2 || name.length > 120) return fail("Escribe tu nombre completo (máximo 120 caracteres).");
      if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(nickname)) return fail("El nickname debe tener entre 3 y 24 caracteres: letras, números, guion o guion bajo.");
      if (!/^\+52\d{10}$/.test(phone)) return fail("Escribe un celular mexicano de 10 dígitos.");
      if (password.length < 8 || password.length > 72) return fail("La contraseña debe tener entre 8 y 72 caracteres.");

      const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? ("unknown:" + phone);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
      const ipHash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { count, error: rateError } = await admin.from("customer_signup_attempts")
        .select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since);
      if (rateError) throw rateError;
      if ((count ?? 0) >= 5) return fail("Has intentado crear varias cuentas. Espera 10 minutos y vuelve a intentarlo.", 429);
      const { error: attemptError } = await admin.from("customer_signup_attempts").insert({ ip_hash: ipHash });
      if (attemptError) throw attemptError;

      const [{ data: phoneMatch, error: phoneError }, { data: nickMatch, error: nickError }] = await Promise.all([
        admin.from("customers").select("id").eq("phone", phone).limit(1).maybeSingle(),
        admin.from("customers").select("id").ilike("nickname", nickname).limit(1).maybeSingle(),
      ]);
      if (phoneError) throw phoneError;
      if (nickError) throw nickError;
      if (phoneMatch) return fail("Ese número ya está registrado. Si es tu cuenta, solicita ayuda en Caja.", 409);
      if (nickMatch) return fail("Ese nickname ya está ocupado. Elige otro.", 409);

      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: phoneAuthEmail(phone), email_confirm: true, password,
        user_metadata: { full_name: name, nickname, customer_phone: phone },
      });
      if (createError || !created.user) {
        const message = errorText(createError).toLowerCase();
        if (message.includes("already") || message.includes("unique") || message.includes("phone")) {
          return fail("Ese número ya está registrado. Solicita ayuda en Caja si necesitas recuperar tu cuenta.", 409);
        }
        throw createError ?? new Error("No se pudo crear la cuenta.");
      }

      const customerId = created.user.id;
      const { error: customerError } = await admin.from("customers").insert({
        id: customerId, name, nickname, phone, email: null, code: newCode(),
      });
      if (customerError) {
        await admin.auth.admin.deleteUser(customerId);
        if (customerError.code === "23505") return fail("El número o nickname ya está registrado. Revisa los datos e inténtalo de nuevo.", 409);
        throw customerError;
      }
      const { error: linkError } = await admin.from("account_links").insert({
        supabase_user_id: customerId, customer_id: customerId,
      });
      if (linkError) {
        await admin.from("customers").delete().eq("id", customerId);
        await admin.auth.admin.deleteUser(customerId);
        throw linkError;
      }
      return json({ ok: true });
    }

    if (isCustomerRoute && !user) return fail("Inicia sesión para continuar.", 401);
    if (isCustomerRoute && user) {
      const linkedCustomer = await customerIdForUser(user.id);
      if (linkedCustomer) {
        const { data: security, error: securityError } = await admin.from("customers")
          .select("password_reset_required").eq("id", linkedCustomer).maybeSingle();
        if (securityError) throw securityError;
        if (security?.password_reset_required) return fail("Por seguridad, primero debes cambiar tu contraseña temporal.", 428);
      }
    }

    if (path === "/app-api/account-status" && method === "GET") {
      if (!user) return fail("Inicia sesión para continuar.", 401);
      const customerId = await customerIdForUser(user.id);
      if (!customerId) return json({ passwordResetRequired: false });
      const { data, error } = await admin.from("customers")
        .select("password_reset_required").eq("id", customerId).maybeSingle();
      if (error) throw error;
      return json({ passwordResetRequired: Boolean(data?.password_reset_required) });
    }

    if (path === "/app-api/password-reset-complete" && method === "POST") {
      if (!user) return fail("Inicia sesión para continuar.", 401);
      const customerId = await customerIdForUser(user.id);
      if (!customerId) return fail("No encontramos tu tarjeta vinculada.", 404);
      const body = await bodyJson(req);
      const password = String(body.password ?? "");
      if (password.length < 8 || password.length > 72) return fail("La contraseña debe tener entre 8 y 72 caracteres.");
      const { data: security, error: securityError } = await admin.from("customers")
        .select("password_reset_required,temporary_password_fingerprint").eq("id", customerId).maybeSingle();
      if (securityError) throw securityError;
      if (!security?.password_reset_required) return fail("No hay una recuperación pendiente para esta cuenta.", 409);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
      const fingerprint = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
      if (security.temporary_password_fingerprint && fingerprint === security.temporary_password_fingerprint) {
        return fail("Elige una contraseña diferente a la temporal que te dieron en Caja.");
      }
      const { error: passwordError } = await admin.auth.admin.updateUserById(user.id, { password });
      if (passwordError) return fail(passwordError.message || "No se pudo actualizar la contraseña.");
      const { error: updateError } = await admin.from("customers").update({
        password_reset_required: false, temporary_password_fingerprint: null,
      }).eq("id", customerId);
      if (updateError) throw updateError;
      return json({ ok: true });
    }

    if (path === "/app-api/access" && method === "GET") {
      return json({ role: staff?.role ?? null });
    }

    if (path === "/app-api/card" && method === "GET") {
      if (!user) return json({ customer: null, balance: 0, rewards: [], events: [] });
      const customerId = await customerIdForUser(user.id);
      if (customerId) {
        const { data: security, error: securityError } = await admin.from("customers")
          .select("password_reset_required").eq("id", customerId).maybeSingle();
        if (securityError) throw securityError;
        if (security?.password_reset_required) return fail("Por seguridad, primero debes cambiar tu contraseña temporal.", 428);
      }
      const { data: rewards, error: rewardsError } = await admin.from("rewards")
        .select("id,name,description,stamps_cost,image_key").eq("active", true).order("stamps_cost").order("id");
      if (rewardsError) throw rewardsError;
      if (!customerId) return json({ customer: null, balance: 0, rewards: rewards ?? [], events: [] });
      const [{ data: customer, error: customerError }, { data: events, error: eventsError }, { data: balance, error: balanceError }] = await Promise.all([
        admin.from("customers").select("id,name,nickname,phone,code,avatar_key").eq("id", customerId).maybeSingle(),
        admin.from("stamp_events").select("id,kind,amount,reward_name,created_at").eq("customer_id", customerId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(15),
        admin.rpc("kei_customer_balance", { p_customer_id: customerId }),
      ]);
      if (customerError) throw customerError;
      if (eventsError) throw eventsError;
      if (balanceError) throw balanceError;
      return json({ customer, balance: balance ?? 0, rewards: rewards ?? [], events: events ?? [] });
    }

    if (path === "/app-api/profile/avatar" && (method === "POST" || method === "DELETE")) {
      if (!user) return fail("Inicia sesión para continuar.", 401);
      const customerId = await customerIdForUser(user.id);
      if (!customerId) return fail("Primero abre tu tarjeta para crearla.", 404);
      const { data: current, error: currentError } = await admin.from("customers")
        .select("avatar_key").eq("id", customerId).maybeSingle();
      if (currentError) throw currentError;
      if (!current) return fail("No se encontró tu tarjeta.", 404);

      if (method === "DELETE") {
        const { error } = await admin.from("customers").update({ avatar_key: null }).eq("id", customerId);
        if (error) throw error;
        if (current.avatar_key) {
          await admin.from("files").delete().eq("key", current.avatar_key).eq("owner_id", user.id);
          await admin.storage.from(BUCKET).remove([current.avatar_key]);
        }
        return json({ ok: true, avatar_key: null });
      }

      const type = (req.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
      if (!IMAGE_TYPES.has(type)) return fail("Solo se aceptan imágenes JPG, PNG, WEBP o GIF.", 415);
      const bytes = await req.arrayBuffer();
      if (!bytes.byteLength || bytes.byteLength > IMAGE_MAX) return fail("La foto debe pesar menos de 5 MB.", 413);
      let name = "foto-de-perfil";
      try { name = decodeURIComponent(req.headers.get("X-File-Name") ?? name).slice(0, 200); } catch {}
      const key = crypto.randomUUID();
      const { error: uploadError } = await admin.storage.from(BUCKET).upload(key, bytes, { contentType: type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: insertError } = await admin.from("files").insert({ key, owner_id: user.id, name, content_type: type, byte_size: bytes.byteLength });
      if (insertError) {
        await admin.storage.from(BUCKET).remove([key]);
        throw insertError;
      }
      const { error: updateError } = await admin.from("customers").update({ avatar_key: key }).eq("id", customerId);
      if (updateError) {
        await admin.from("files").delete().eq("key", key);
        await admin.storage.from(BUCKET).remove([key]);
        throw updateError;
      }
      if (current.avatar_key) {
        await admin.from("files").delete().eq("key", current.avatar_key).eq("owner_id", user.id);
        await admin.storage.from(BUCKET).remove([current.avatar_key]);
      }
      return json({ ok: true, avatar_key: key });
    }

    if (path === "/app-api/join" && method === "POST") {
      const { error } = await admin.rpc("kei_resolve_customer", {
        p_user_id: user.id, p_email: user.email, p_name: user.name, p_new_code: newCode(),
      });
      if (error) {
        if (errorText(error).includes("EMAIL_MATCHES_MULTIPLE_CUSTOMERS")) {
          return fail("Tu correo aparece en más de una tarjeta. Contacta al personal para vincularla sin perder tu historial.", 409);
        }
        throw error;
      }
      return json({ ok: true });
    }

    if (path === "/app-api/visit" && method === "POST") {
      const b = await bodyJson(req);
      const token = String(b.token ?? "").trim().replace(/^VISITA:/, "");
      if (!/^[a-f0-9]{32}$/.test(token)) return fail("Este QR no es válido");
      const customerId = await customerIdForUser(user.id);
      if (!customerId) return fail("Primero abre tu tarjeta para crearla");
      const { error } = await admin.rpc("kei_register_visit", { p_customer_id: customerId, p_token: token });
      if (error) {
        if (errorText(error).includes("VISIT_COOLDOWN")) return fail("Ya registraste una visita hace poco. ¡Nos vemos pronto!");
        return fail("Este QR ya venció o ya se usó. Pide uno nuevo en caja.");
      }
      return json({ ok: true });
    }

    if (path === "/app-api/customers" && method === "GET") {
      if (!staff) return noAccess();
      const q = (url.searchParams.get("q") ?? "").trim();
      if (q.length < 2) return json([]);
      const escaped = q.replace(/[%,().*]/g, " ");
      const { data, error } = await admin.from("customers").select("id,name,email,nickname,phone,code")
        .or("code.ilike." + escaped + ",name.ilike.%" + escaped + "%,nickname.ilike.%" + escaped + "%,phone.ilike.%" + escaped + "%,email.ilike.%" + escaped + "%").limit(20);
      if (error) throw error;
      const ids = (data ?? []).map((row: any) => row.id);
      const { data: summaries, error: summaryError } = ids.length
        ? await admin.rpc("kei_customer_summaries", { p_customer_ids: ids })
        : { data: [], error: null };
      if (summaryError) throw summaryError;
      const balances = new Map((summaries ?? []).map((row: any) => [row.customer_id, row.balance]));
      const rows = (data ?? []).map((row: any) => ({ ...row, balance: balances.get(row.id) ?? 0 }));
      rows.sort((a: any, b: any) => Number(b.code.toUpperCase() === q.toUpperCase()) - Number(a.code.toUpperCase() === q.toUpperCase()));
      return json(rows);
    }

    if (path === "/app-api/customers/recent" && method === "GET") {
      if (!isAdmin(staff)) return noAccess();
      const { data, error } = await admin.from("customers").select("id,name,email,nickname,phone,code,created_at").order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      const ids = (data ?? []).map((row: any) => row.id);
      const { data: summaries, error: summaryError } = ids.length
        ? await admin.rpc("kei_customer_summaries", { p_customer_ids: ids })
        : { data: [], error: null };
      if (summaryError) throw summaryError;
      const totals = new Map((summaries ?? []).map((row: any) => [row.customer_id, { balance: row.balance, last_visit: row.last_activity }]));
      return json((data ?? []).map((row: any) => ({ ...row, ...(totals.get(row.id) ?? { balance: 0, last_visit: null }) })));
    }

    const customerMatch = path.match(/^\/app-api\/customers\/([^/]+)$/);
    if (customerMatch && method === "GET") {
      if (!staff) return noAccess();
      const id = decodeURIComponent(customerMatch[1]);
      const [{ data: customer, error }, { data: events, error: eventError }, { data: rewards, error: rewardError }, { data: balance, error: balanceError }] = await Promise.all([
        admin.from("customers").select("id,name,email,nickname,phone,code,password_reset_required,last_password_reset_at").eq("id", id).maybeSingle(),
        admin.from("stamp_events").select("id,kind,amount,reward_name,created_at").eq("customer_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(10),
        admin.from("rewards").select("id,name,description,stamps_cost,image_key").eq("active", true).order("stamps_cost").order("id"),
        admin.rpc("kei_customer_balance", { p_customer_id: id }),
      ]);
      if (error) throw error;
      if (eventError) throw eventError;
      if (rewardError) throw rewardError;
      if (balanceError) throw balanceError;
      if (!customer) return fail("No se encontró al cliente", 404);
      return json({ customer, balance: balance ?? 0, events: events ?? [], rewards: rewards ?? [] });
    }

    const recoverMatch = path.match(/^\/app-api\/customers\/([^/]+)\/recover$/);
    if (recoverMatch && method === "POST") {
      if (!isAdmin(staff)) return noAccess();
      const id = decodeURIComponent(recoverMatch[1]);
      const { data: customer, error: customerError } = await admin.from("customers")
        .select("id,name,phone").eq("id", id).maybeSingle();
      if (customerError) throw customerError;
      if (!customer) return fail("No se encontró al cliente.", 404);
      if (!customer.phone) return fail("Primero registra el celular del cliente en Editar ficha antes de recuperar su acceso.", 409);
      const { data: link, error: linkError } = await admin.from("account_links")
        .select("supabase_user_id").eq("customer_id", id).maybeSingle();
      if (linkError) throw linkError;
      if (!link?.supabase_user_id) return fail("Este cliente todavía no tiene una cuenta de acceso vinculada.", 409);
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
      const random = crypto.getRandomValues(new Uint8Array(20));
      const temporaryPassword = Array.from(random, b => chars[b % chars.length]).join("");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(temporaryPassword));
      const fingerprint = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
      const { error: updateError } = await admin.from("customers").update({
        password_reset_required: true, temporary_password_fingerprint: fingerprint,
        last_password_reset_at: new Date().toISOString(), last_password_reset_by: user.id,
      }).eq("id", id);
      if (updateError) throw updateError;
      const { error: passwordError } = await admin.auth.admin.updateUserById(link.supabase_user_id, {
        password: temporaryPassword,
      });
      if (passwordError) {
        await admin.from("customers").update({
          password_reset_required: false, temporary_password_fingerprint: null,
        }).eq("id", id);
        throw passwordError;
      }
      return json({ ok: true, temporaryPassword, customerName: customer.name });
    }

    if (customerMatch && method === "PUT") {
      if (!isAdmin(staff)) return noAccess();
      const id = decodeURIComponent(customerMatch[1]);
      const body = await req.json().catch(() => ({}));
      const name = String(body.name ?? "").trim();
      const email = String(body.email ?? "").trim().toLowerCase() || null;
      const nickname = String(body.nickname ?? "").trim() || null;
      const rawPhone = String(body.phone ?? "").trim();
      const digits = rawPhone.replace(/\D/g, "");
      const phone = !rawPhone ? null : digits.length === 10 ? "+52" + digits :
        digits.length === 12 && digits.startsWith("52") ? "+" + digits : rawPhone;
      if (!name || name.length > 120) return fail("El nombre es obligatorio y debe tener máximo 120 caracteres", 400);
      if (email && (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) return fail("Escribe un correo válido", 400);
      if (nickname && !/^[\p{L}\p{N}_-]{3,24}$/u.test(nickname)) return fail("El nickname debe tener entre 3 y 24 caracteres: letras, números, guion o guion bajo.");
      if (phone && !/^\+52\d{10}$/.test(phone)) return fail("Escribe un celular mexicano de 10 dígitos.");
      const { data: link, error: linkError } = await admin.from("account_links")
        .select("supabase_user_id").eq("customer_id", id).maybeSingle();
      if (linkError) throw linkError;
      if (link?.supabase_user_id && phone) {
        const { data: authRecord, error: authReadError } = await admin.auth.admin.getUserById(link.supabase_user_id);
        if (authReadError) throw authReadError;
        const currentMetadata = authRecord.user?.user_metadata ?? {};
        const { error: authUpdateError } = await admin.auth.admin.updateUserById(link.supabase_user_id, {
          email: phoneAuthEmail(phone), email_confirm: true,
          user_metadata: { ...currentMetadata, full_name: name, nickname, customer_phone: phone },
        });
        if (authUpdateError) {
          if (String(authUpdateError.message).toLowerCase().includes("already")) return fail("Ese celular ya está vinculado a otra cuenta.", 409);
          throw authUpdateError;
        }
      }
      const { data, error } = await admin.from("customers").update({ name, email, nickname, phone })
        .eq("id", id).select("id").maybeSingle();
      if (error) {
        if (error.code === "23505") return fail("Ese correo ya está registrado en otro cliente", 409);
        throw error;
      }
      if (!data) return fail("No se encontró al cliente", 404);
      return json({ ok: true });
    }

    if (path === "/app-api/stamp" && method === "POST") {
      if (!staff) return noAccess();
      const b = await bodyJson(req);
      const n = Math.round(Number(b.amount));
      if (!Number.isFinite(n) || n < 1 || n > 10) return fail("Cantidad de sellos inválida");
      const { error } = await admin.rpc("kei_add_stamp", { p_customer_id: String(b.customerId ?? ""), p_amount: n, p_staff_user_id: staff.user_id });
      if (error) return fail(errorText(error).includes("CUSTOMER_NOT_FOUND") ? "No se encontró al cliente" : "No se pudo registrar el movimiento");
      return json({ ok: true });
    }

    if (path === "/app-api/redeem" && method === "POST") {
      if (!staff) return noAccess();
      const b = await bodyJson(req);
      const rewardId = String(b.rewardId ?? "");
      if (!/^\d+$/.test(rewardId)) return fail("Premio inválido");
      const { error } = await admin.rpc("kei_redeem_reward", { p_customer_id: String(b.customerId ?? ""), p_reward_id: rewardId, p_staff_user_id: staff.user_id });
      if (error) {
        const msg = errorText(error);
        if (msg.includes("INSUFFICIENT_STAMPS")) return fail("No le alcanzan los sellos para ese premio");
        if (msg.includes("REWARD_NOT_AVAILABLE")) return fail("El premio ya no está disponible");
        return fail("No se pudo realizar el canje");
      }
      return json({ ok: true });
    }

    if (path === "/app-api/undo" && method === "POST") {
      if (!staff) return noAccess();
      const b = await bodyJson(req);
      const { error } = await admin.rpc("kei_undo_last_event", { p_customer_id: String(b.customerId ?? "") });
      if (error) return fail("Solo se puede deshacer el último movimiento de los últimos 30 minutos");
      return json({ ok: true });
    }

    if (path === "/app-api/visit-code" && method === "POST") {
      if (!staff) return noAccess();
      const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
      const { data, error } = await admin.rpc("kei_create_visit_code", { p_token: token, p_staff_user_id: staff.user_id });
      if (error) throw error;
      return json({ token, expiresAt: data });
    }

    if (path === "/app-api/rewards" && method === "GET") {
      if (!isAdmin(staff)) return noAccess();
      const { data, error } = await admin.from("rewards").select("id,name,description,stamps_cost,active,image_key").order("stamps_cost").order("id");
      if (error) throw error;
      return json(data ?? []);
    }

    const rewardMatch = path.match(/^\/app-api\/rewards\/([^/]+)$/);
    if (path === "/app-api/rewards" && method === "POST") {
      if (!isAdmin(staff)) return noAccess();
      const b = await bodyJson(req);
      const name = String(b.name ?? "").trim();
      const description = String(b.description ?? "").trim() || null;
      const cost = Math.round(Number(b.stampsCost));
      if (!name) return fail("Escribe el nombre del premio");
      if (!Number.isFinite(cost) || cost < 1 || cost > 100) return fail("Los sellos deben ser entre 1 y 100");
      const { error } = await admin.from("rewards").insert({ name, description, stamps_cost: cost, active: b.active !== false, image_key: b.imageKey ? String(b.imageKey) : null });
      if (error) throw error;
      return json({ ok: true });
    }
    if (rewardMatch && method === "PUT") {
      if (!isAdmin(staff)) return noAccess();
      const b = await bodyJson(req);
      const name = String(b.name ?? "").trim();
      const description = String(b.description ?? "").trim() || null;
      const cost = Math.round(Number(b.stampsCost));
      if (!name) return fail("Escribe el nombre del premio");
      if (!Number.isFinite(cost) || cost < 1 || cost > 100) return fail("Los sellos deben ser entre 1 y 100");
      const { error } = await admin.from("rewards").update({ name, description, stamps_cost: cost, active: b.active !== false, image_key: b.imageKey ? String(b.imageKey) : null, updated_at: new Date().toISOString() }).eq("id", rewardMatch[1]);
      if (error) throw error;
      return json({ ok: true });
    }
    if (rewardMatch && method === "DELETE") {
      if (!isAdmin(staff)) return noAccess();
      const { error } = await admin.from("rewards").delete().eq("id", rewardMatch[1]);
      if (error) throw error;
      return json({ ok: true });
    }

    if (path === "/app-api/files" && method === "POST") {
      if (!isAdmin(staff)) return noAccess();
      const type = (req.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
      if (!IMAGE_TYPES.has(type)) return fail("Solo se aceptan imágenes JPG, PNG, WEBP o GIF", 415);
      const length = Number(req.headers.get("Content-Length") ?? 0);
      if (length > IMAGE_MAX) return fail("La imagen debe pesar menos de 5 MB", 413);
      const bytes = await req.arrayBuffer();
      if (!bytes.byteLength || bytes.byteLength > IMAGE_MAX) return fail("La imagen debe pesar menos de 5 MB", 413);
      let name = "imagen";
      try { name = decodeURIComponent(req.headers.get("X-File-Name") ?? "imagen").slice(0, 200); } catch {}
      const key = crypto.randomUUID();
      const { error: uploadError } = await admin.storage.from(BUCKET).upload(key, bytes, { contentType: type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: insertError } = await admin.from("files").insert({ key, owner_id: user.id, name, content_type: type, byte_size: bytes.byteLength });
      if (insertError) {
        await admin.storage.from(BUCKET).remove([key]);
        throw insertError;
      }
      return json({ key });
    }

    const fileMatch = path.match(/^\/app-api\/files\/([^/]+)$/);
    if (fileMatch && method === "GET") {
      if (!user) return fail("Inicia sesión", 401);
      const key = decodeURIComponent(fileMatch[1]);
      const { data: file, error } = await admin.from("files").select("*").eq("key", key).maybeSingle();
      if (error) throw error;
      if (!file) return fail("Not found", 404);
      const customerId = await customerIdForUser(user.id);
      const { data: staffOwner, error: staffOwnerError } = await admin.from("staff_members").select("user_id").eq("supabase_user_id", user.id).maybeSingle();
      if (staffOwnerError) throw staffOwnerError;
      const ownerIds = [user.id, ...(customerId ? [customerId] : []), ...(staffOwner?.user_id ? [staffOwner.user_id] : [])];
      const [{ data: owned, error: ownedError }, { data: reward, error: rewardError }] = await Promise.all([
        admin.from("files").select("key").eq("key", key).in("owner_id", ownerIds).maybeSingle(),
        admin.from("rewards").select("id").eq("image_key", key).eq("active", true).limit(1).maybeSingle(),
      ]);
      if (ownedError) throw ownedError;
      if (rewardError) throw rewardError;
      if (!owned && !reward) return fail("Not found", 404);
      const { data: blob, error: storageError } = await admin.storage.from(BUCKET).download(key);
      if (storageError || !blob) return fail("Not found", 404);
      return new Response(blob, { headers: { ...cors, "Content-Type": file.content_type, "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline; filename*=UTF-8''" + encodeURIComponent(file.name), "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, max-age=300" } });
    }

    if (path === "/app-api/staff" && method === "GET") {
      if (!isAdmin(staff)) return noAccess();
      const { data, error } = await admin.from("staff_members").select("email,name,role,user_id,supabase_user_id").order("role").order("email");
      if (error) throw error;
      return json((data ?? []).map((row: any) => ({ email: row.email, name: row.name, role: row.role, joined: Boolean(row.supabase_user_id) })));
    }
    if (path === "/app-api/staff" && method === "POST") {
      if (!isAdmin(staff)) return noAccess();
      const b = await bodyJson(req);
      const email = String(b.email ?? "").trim().toLowerCase();
      const role = b.role === "admin" ? "admin" : "staff";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Escribe un correo válido");
      const { error } = await admin.from("staff_members").upsert({ email, role }, { onConflict: "email" });
      if (error) throw error;
      return json({ ok: true });
    }
    if (path === "/app-api/staff" && method === "DELETE") {
      if (!isAdmin(staff)) return noAccess();
      const email = (url.searchParams.get("email") ?? "").toLowerCase();
      if (email === staff.email.toLowerCase()) return fail("No puedes quitarte a ti mismo");
      const { error } = await admin.from("staff_members").delete().eq("email", email);
      if (error) throw error;
      return json({ ok: true });
    }

    return fail("Ruta no encontrada", 404);
  } catch (error) {
    console.error("KEI-LEA API error:", error);
    return fail("No se pudo completar la operación. Intenta de nuevo.", 500);
  }
});