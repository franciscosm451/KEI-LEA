import { Hono } from "hono";
import { neon, types } from "@neondatabase/serverless";
import { auth } from "./auth";

types.setTypeParser(types.builtins.NUMERIC, (v) => Number(v));
types.setTypeParser(types.builtins.DATE, (v) => v);

type Env = { Bindings: { DATABASE_URL: string; BUCKET: any; SUPABASE_URL: string; SUPABASE_PUBLISHABLE_KEY: string } };
const app = new Hono<Env>();

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const IMAGE_MAX = 5 * 1024 * 1024;

type Staff = { email: string; user_id: string | null; name: string | null; role: "admin" | "staff" };

async function getStaff(c: any, sql: any): Promise<Staff | null> {
	const u = await auth(c).user();
	if (!u) return null;
	const [byId] = await sql`SELECT email, user_id, name, role FROM staff_members WHERE user_id = ${u.id}`;
	if (byId) return byId;
	const [byEmail] = await sql`
		UPDATE staff_members SET user_id = ${u.id}, name = COALESCE(name, ${u.name ?? null})
		WHERE lower(email) = lower(${u.email}) AND user_id IS NULL RETURNING email, user_id, name, role`;
	return byEmail ?? null;
}

const NO = (c: any) => c.json({ error: "No tienes acceso a esta acción" }, 403);

app.get("/app-api/access", async (c) => {
	const s = await getStaff(c, neon(c.env.DATABASE_URL));
	return c.json({ role: s?.role ?? null });
});

// ---- Clientes ----
app.get("/app-api/customers", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	if (!(await getStaff(c, sql))) return NO(c);
	const q = (c.req.query("q") ?? "").trim();
	if (q.length < 2) return c.json([]);
	const like = `%${q}%`;
	const rows = await sql`
		SELECT c.id, c.name, c.email, c.code,
			COALESCE((SELECT SUM(amount) FROM stamp_events e WHERE e.customer_id = c.id), 0)::int AS balance
		FROM customers c
		WHERE upper(c.code) = upper(${q}) OR c.name ILIKE ${like} OR c.email ILIKE ${like}
		ORDER BY (upper(c.code) = upper(${q})) DESC, c.name LIMIT 20`;
	return c.json(rows);
});

app.get("/app-api/customers/recent", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (s?.role !== "admin") return NO(c);
	return c.json(await sql`
		SELECT cu.id, cu.name, cu.email, cu.code, cu.created_at,
			COALESCE((SELECT SUM(amount) FROM stamp_events e WHERE e.customer_id = cu.id), 0)::int AS balance,
			(SELECT MAX(created_at) FROM stamp_events e WHERE e.customer_id = cu.id) AS last_visit
		FROM customers cu ORDER BY cu.created_at DESC LIMIT 200`);
});

app.get("/app-api/customers/:id", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	if (!(await getStaff(c, sql))) return NO(c);
	const id = c.req.param("id");
	const [customer] = await sql`SELECT id, name, email, code FROM customers WHERE id = ${id}`;
	if (!customer) return c.json({ error: "No se encontró al cliente" }, 404);
	const [{ balance }] = await sql`SELECT COALESCE(SUM(amount), 0)::int AS balance FROM stamp_events WHERE customer_id = ${id}`;
	const events = await sql`
		SELECT id::text AS id, kind, amount, reward_name, created_at
		FROM stamp_events WHERE customer_id = ${id} ORDER BY created_at DESC, id DESC LIMIT 10`;
	const rewards = await sql`SELECT id::text AS id, name, description, stamps_cost, image_key FROM rewards WHERE active ORDER BY stamps_cost, id`;
	return c.json({ customer, balance, events, rewards });
});

app.post("/app-api/stamp", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (!s) return NO(c);
	const { customerId, amount } = await c.req.json();
	const n = Math.round(Number(amount));
	if (!Number.isFinite(n) || n < 1 || n > 10) return c.json({ error: "Cantidad de sellos inválida" }, 400);
	const rows = await sql`
		INSERT INTO stamp_events (customer_id, kind, amount, staff_id)
		SELECT id, 'stamp', ${n}, ${s.user_id} FROM customers WHERE id = ${String(customerId)} RETURNING id`;
	if (rows.length === 0) return c.json({ error: "No se encontró al cliente" }, 404);
	return c.json({ ok: true });
});

app.post("/app-api/redeem", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (!s) return NO(c);
	const { customerId, rewardId } = await c.req.json();
	const rows = await sql`
		INSERT INTO stamp_events (customer_id, kind, amount, reward_id, reward_name, staff_id)
		SELECT cu.id, 'redeem', -r.stamps_cost, r.id, r.name, ${s.user_id}
		FROM customers cu, rewards r
		WHERE cu.id = ${String(customerId)} AND r.id = ${String(rewardId)}::bigint AND r.active
			AND COALESCE((SELECT SUM(amount) FROM stamp_events e WHERE e.customer_id = cu.id), 0) >= r.stamps_cost
		RETURNING id`;
	if (rows.length === 0) return c.json({ error: "No le alcanzan los sellos para ese premio" }, 400);
	return c.json({ ok: true });
});

app.post("/app-api/undo", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	if (!(await getStaff(c, sql))) return NO(c);
	const { customerId } = await c.req.json();
	const rows = await sql`
		DELETE FROM stamp_events WHERE id = (
			SELECT id FROM stamp_events WHERE customer_id = ${String(customerId)} ORDER BY created_at DESC, id DESC LIMIT 1
		) AND created_at > NOW() - INTERVAL '30 minutes' RETURNING id`;
	if (rows.length === 0) return c.json({ error: "Solo se puede deshacer un movimiento de los últimos 30 minutos" }, 400);
	return c.json({ ok: true });
});

// ---- QR de visita: el personal muestra un código de un solo uso que vence en 3 minutos ----
app.post("/app-api/visit-code", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (!s) return NO(c);
	const token = crypto.randomUUID().replace(/-/g, "");
	const [row] = await sql`
		INSERT INTO visit_codes (token, staff_id, expires_at) VALUES (${token}, ${s.user_id}, NOW() + INTERVAL '3 minutes')
		RETURNING expires_at`;
	return c.json({ token, expiresAt: row.expires_at });
});

// ---- Premios (solo administración) ----
app.get("/app-api/rewards", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (s?.role !== "admin") return NO(c);
	return c.json(await sql`SELECT id::text AS id, name, description, stamps_cost, active, image_key FROM rewards ORDER BY stamps_cost, id`);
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
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (s?.role !== "admin") return NO(c);
	const f = rewardFields(await c.req.json());
	if ("error" in f) return c.json({ error: f.error }, 400);
	await sql`INSERT INTO rewards (name, description, stamps_cost, active, image_key) VALUES (${f.name}, ${f.description}, ${f.cost}, ${f.active}, ${f.imageKey})`;
	return c.json({ ok: true });
});

app.put("/app-api/rewards/:id", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (s?.role !== "admin") return NO(c);
	const f = rewardFields(await c.req.json());
	if ("error" in f) return c.json({ error: f.error }, 400);
	await sql`UPDATE rewards SET name = ${f.name}, description = ${f.description}, stamps_cost = ${f.cost}, active = ${f.active},
		image_key = ${f.imageKey}, updated_at = NOW() WHERE id = ${c.req.param("id")}::bigint`;
	return c.json({ ok: true });
});

app.delete("/app-api/rewards/:id", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (s?.role !== "admin") return NO(c);
	await sql`DELETE FROM rewards WHERE id = ${c.req.param("id")}::bigint`;
	return c.json({ ok: true });
});

// ---- Imágenes de premios ----
app.post("/app-api/files", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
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
	const user = await auth(c).user();
	await c.env.BUCKET.put(`files/${key}`, body, { httpMetadata: { contentType: type } });
	await sql`INSERT INTO files (key, owner_id, name, content_type, byte_size) VALUES (${key}, ${user?.id ?? null}, ${name}, ${type}, ${body.byteLength})`;
	return c.json({ key });
});

// Las imágenes de premios las ve cualquiera que haya iniciado sesión; el resto de archivos, solo quien los subió
app.get("/app-api/files/:key", async (c) => {
	const user = await auth(c).user();
	if (!user) return c.json({ error: "Inicia sesión" }, 401);
	const sql = neon(c.env.DATABASE_URL);
	const [file] = await sql`
		SELECT * FROM files WHERE key = ${c.req.param("key")}
		AND (owner_id = ${user.id} OR EXISTS (SELECT 1 FROM rewards r WHERE r.image_key = files.key AND r.active))`;
	const object = file && (await c.env.BUCKET.get(`files/${file.key}`));
	if (!object) return c.json({ error: "Not found" }, 404);
	return new Response(object.body, {
		headers: {
			"Content-Type": file.content_type,
			"X-Content-Type-Options": "nosniff",
			"Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
			"Content-Security-Policy": "default-src 'none'; sandbox",
			"Cache-Control": "private, max-age=300",
		},
	});
});

// ---- Personal (solo administración) ----
app.get("/app-api/staff", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (s?.role !== "admin") return NO(c);
	return c.json(await sql`SELECT email, name, role, (user_id IS NOT NULL) AS joined FROM staff_members ORDER BY role, email`);
});

app.post("/app-api/staff", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (s?.role !== "admin") return NO(c);
	const b = await c.req.json();
	const email = String(b.email ?? "").trim().toLowerCase();
	const role = b.role === "admin" ? "admin" : "staff";
	if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return c.json({ error: "Escribe un correo válido" }, 400);
	await sql`INSERT INTO staff_members (email, role) VALUES (${email}, ${role}) ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role`;
	return c.json({ ok: true });
});

app.delete("/app-api/staff", async (c) => {
	const sql = neon(c.env.DATABASE_URL);
	const s = await getStaff(c, sql);
	if (s?.role !== "admin") return NO(c);
	const email = (c.req.query("email") ?? "").toLowerCase();
	if (email === s.email.toLowerCase()) return c.json({ error: "No puedes quitarte a ti mismo" }, 400);
	await sql`DELETE FROM staff_members WHERE lower(email) = ${email}`;
	return c.json({ ok: true });
});

export default app;
