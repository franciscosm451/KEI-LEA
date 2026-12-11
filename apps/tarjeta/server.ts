import { Hono } from "hono";
import { neon, types } from "@neondatabase/serverless";
import { auth } from "./auth";

types.setTypeParser(types.builtins.NUMERIC, (v) => Number(v));
types.setTypeParser(types.builtins.DATE, (v) => v);

type Env = { Bindings: { DATABASE_URL: string; BUCKET: any; SUPABASE_URL: string; SUPABASE_PUBLISHABLE_KEY: string } };
const app = new Hono<Env>();

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newCode() {
	let s = "";
	for (let i = 0; i < 6; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
	return s;
}

app.get("/app-api/card", async (c) => {
	const u = await auth(c).user();
	if (!u) return c.json({ customer: null, balance: 0, rewards: [], events: [] });
	const sql = neon(c.env.DATABASE_URL);
	const [customer] = await sql`SELECT id, name, code FROM customers WHERE id = ${u.id}`;
	const rewards = await sql`SELECT id::text AS id, name, description, stamps_cost, image_key FROM rewards WHERE active ORDER BY stamps_cost, id`;
	if (!customer) return c.json({ customer: null, balance: 0, rewards, events: [] });
	const [{ balance }] = await sql`SELECT COALESCE(SUM(amount), 0)::int AS balance FROM stamp_events WHERE customer_id = ${u.id}`;
	const events = await sql`
		SELECT id::text AS id, kind, amount, reward_name, created_at
		FROM stamp_events WHERE customer_id = ${u.id} ORDER BY created_at DESC, id DESC LIMIT 15`;
	return c.json({ customer, balance, rewards, events });
});

app.post("/app-api/join", async (c) => {
	const u = await auth(c).user();
	if (!u) return c.json({ ok: true });
	const sql = neon(c.env.DATABASE_URL);
	const name = u.name?.trim() || u.email.split("@")[0];
	for (let i = 0; i < 8; i++) {
		const rows = await sql`
			INSERT INTO customers (id, name, email, code) VALUES (${u.id}, ${name}, ${u.email}, ${newCode()})
			ON CONFLICT DO NOTHING RETURNING id`;
		if (rows.length > 0) return c.json({ ok: true });
		const [exists] = await sql`SELECT id FROM customers WHERE id = ${u.id}`;
		if (exists) return c.json({ ok: true });
	}
	return c.json({ error: "No se pudo crear la tarjeta" }, 500);
});

// Escanear el QR de la caja: suma una visita (una cada 20 horas y cada QR se usa una sola vez)
app.post("/app-api/visit", async (c) => {
	const u = await auth(c).user();
	if (!u) return c.json({ error: "Inicia sesión para registrar tu visita" }, 401);
	const body = await c.req.json().catch(() => ({}));
	const token = String(body.token ?? "").trim().replace(/^VISITA:/, "");
	if (!/^[a-f0-9]{32}$/.test(token)) return c.json({ error: "Este QR no es válido" }, 400);
	const sql = neon(c.env.DATABASE_URL);
	const [customer] = await sql`SELECT id FROM customers WHERE id = ${u.id}`;
	if (!customer) return c.json({ error: "Primero abre tu tarjeta para crearla" }, 400);
	const [recent] = await sql`
		SELECT 1 FROM stamp_events WHERE customer_id = ${u.id} AND kind = 'visit' AND created_at > NOW() - INTERVAL '20 hours' LIMIT 1`;
	if (recent) return c.json({ error: "Ya registraste una visita hace poco. ¡Nos vemos pronto!" }, 400);
	const rows = await sql`
		WITH claimed AS (
			UPDATE visit_codes SET used_by = ${u.id}, used_at = NOW()
			WHERE token = ${token} AND used_at IS NULL AND expires_at > NOW()
			RETURNING staff_id
		)
		INSERT INTO stamp_events (customer_id, kind, amount, staff_id)
		SELECT ${u.id}, 'visit', 1, staff_id FROM claimed RETURNING id`;
	if (rows.length === 0) return c.json({ error: "Este QR ya venció o ya se usó. Pide uno nuevo en caja." }, 400);
	return c.json({ ok: true });
});

// Imágenes de premios: cualquiera que haya iniciado sesión; el resto de archivos, solo quien los subió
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

export default app;
