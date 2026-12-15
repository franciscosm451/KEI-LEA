import { apiFetch } from "../../../shared/api";
import { PrivateImage } from "../../../shared/PrivateImage";
import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { ArrowLeft, Gift, ImagePlus, Pencil, Plus, QrCode, RefreshCw, Trash2, Undo2 } from "lucide-react";
import { getCurrentUser } from "../../../shared/auth-client";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { Label } from "../components/Label";
import { Switch } from "../components/Switch";
import { Textarea } from "../components/Textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/Select";
import { ProfileMenu } from "../components/ProfileMenu";
import { toast } from "../components/Toast";
import { OrdersAdmin, MenuAdmin } from "../components/OrdersAdmin";

type Hit = { id: string; name: string; email: string | null; nickname: string | null; phone: string | null; code: string; balance: number };
type Reward = { id: string; name: string; description: string | null; stamps_cost: number; active: boolean; image_key: string | null };
type EventRow = { id: string; kind: "stamp" | "redeem" | "visit"; amount: number; reward_name: string | null; created_at: string };
type Detail = { customer: { id: string; name: string; email: string | null; nickname: string | null; phone: string | null; code: string; password_reset_required: boolean; last_password_reset_at: string | null }; balance: number; events: EventRow[]; rewards: Reward[] };
type StaffRow = { email: string; name: string | null; role: "admin" | "staff"; joined: boolean };
type Tab = "stamps" | "customers" | "rewards" | "team" | "orders" | "menu";

const sellos = (n: number) => `${n} ${Math.abs(n) === 1 ? "sello" : "sellos"}`;
const hora = (iso: string) => new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const eventLabel = (e: EventRow) => (e.kind === "stamp" ? "Sello" : e.kind === "visit" ? "Visita por QR" : `Canje: ${e.reward_name ?? "premio"}`);

async function api(path: string, method: string, body?: unknown) {
	const res = await apiFetch(path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || "No se pudo completar");
	return data;
}

async function uploadImage(file: File): Promise<string> {
	const res = await apiFetch("/app-api/files", {
		method: "POST",
		headers: { "Content-Type": file.type, "X-File-Name": encodeURIComponent(file.name) },
		body: file,
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || "No se pudo subir la imagen");
	return data.key as string;
}

// ---------- Sellos ----------

function VisitQR() {
	const [qr, setQr] = useState<{ src: string; token: string; expiresAt: string } | null>(null);
	const [busy, setBusy] = useState(false);

	async function make() {
		setBusy(true);
		try {
			const d = await api("/app-api/visit-code", "POST");
			const src = await QRCode.toDataURL(`VISITA:${d.token}`, { width: 240, margin: 1, color: { dark: "#1f1b16", light: "#fbf8f1" } });
			setQr({ src, token: d.token, expiresAt: d.expiresAt });
		} catch (e: any) {
			toast.error(e.message);
		} finally {
			setBusy(false);
		}
	}

	return (
		<section className="rounded-2xl border border-border bg-surface p-5 text-center">
			<h2 className="font-serif text-lg">Visita por QR</h2>
			<p className="mt-1 text-sm text-secondary">El cliente escanea este código con su app y suma una visita. Vale 3 minutos y una sola vez.</p>
			{qr && (
				<>
					<img src={qr.src} alt="QR de visita" className="mx-auto mt-4 size-60 rounded-xl border border-border" />
					<p className="mt-2 text-xs text-tertiary">Vence a las {new Date(qr.expiresAt).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</p>
					<p className="mt-1 break-all font-mono text-[10px] text-tertiary">{qr.token}</p>
				</>
			)}
			<Button className="mt-4" onClick={make} isLoading={busy}>
				{qr ? <RefreshCw className="size-4" /> : <QrCode className="size-4" />} {qr ? "Nuevo QR" : "Mostrar QR"}
			</Button>
		</section>
	);
}

function CustomerPanel({ id, onBack, adminMode = false }: { id: string; onBack: () => void; adminMode?: boolean }) {
	const qc = useQueryClient();
	const [busy, setBusy] = useState(false);
	const [editing, setEditing] = useState(false);
	const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);
	const { data, isLoading } = useQuery<Detail>({ queryKey: ["customer", id], queryFn: () => apiFetch(`/app-api/customers/${id}`).then((r) => r.json()) });

	async function run(fn: () => Promise<unknown>, ok: string) {
		setBusy(true);
		try {
			await fn();
			await qc.invalidateQueries();
			toast.success(ok);
		} catch (e: any) {
			toast.error(e.message);
		} finally {
			setBusy(false);
		}
	}

	async function generateTemporaryPassword() {
		if (!window.confirm("¿Confirmas que verificaste la identidad del cliente y quieres generar una contraseña temporal nueva? La contraseña anterior dejará de funcionar.")) return;
		setBusy(true);
		setTemporaryPassword(null);
		try {
			const result = await api("/app-api/customers/" + id + "/recover", "POST") as { temporaryPassword: string };
			setTemporaryPassword(result.temporaryPassword);
			await qc.invalidateQueries({ queryKey: ["customer", id] });
			toast.success("Contraseña temporal generada. Compártela directamente con el cliente.");
		} catch (e: any) {
			toast.error(e.message);
		} finally {
			setBusy(false);
		}
	}

	return (
		<div>
			<button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-secondary hover:text-primary">
				<ArrowLeft className="size-4" /> Buscar otro cliente
			</button>
			{isLoading || !data?.customer ? (
				<div className="mt-4 h-64 animate-pulse rounded-2xl bg-inset" />
			) : (
				<>

					<section className="mt-3 rounded-2xl border border-border bg-surface p-5">
						{adminMode && <div className="mb-4 flex flex-wrap justify-end gap-2"><Button variant="tertiary" disabled={busy} onClick={() => setEditing((v) => !v)}><Pencil className="size-4" /> {editing ? "Cancelar edición" : "Editar ficha"}</Button><Button variant="tertiary" disabled={busy} onClick={generateTemporaryPassword}>Ayudar a recuperar acceso</Button></div>}
						{temporaryPassword && <div className="mb-4 rounded-xl border border-accent-edge bg-inset p-3"><p className="text-xs font-semibold">Contraseña temporal (se muestra una sola vez)</p><p className="mt-2 break-all font-mono text-lg tracking-wider">{temporaryPassword}</p><Button className="mt-2" variant="tertiary" onClick={() => { void navigator.clipboard.writeText(temporaryPassword); toast.success("Contraseña copiada"); }}>Copiar contraseña</Button><p className="mt-2 text-xs text-secondary">Entrégala directamente al cliente y no la guardes en la ficha. La app le exigirá crear una contraseña distinta al iniciar sesión.</p></div>}
						{editing && adminMode && (
							<form className="mb-5 space-y-3" onSubmit={async (e) => {
								e.preventDefault();
								const values = new FormData(e.currentTarget);
								await run(() => api("/app-api/customers/" + id, "PUT", { name: String(values.get("name") ?? ""), email: String(values.get("email") ?? ""), nickname: String(values.get("nickname") ?? ""), phone: String(values.get("phone") ?? "") }), "Ficha actualizada");
								setEditing(false);
							}}>
								<div><Label htmlFor="customer-name">Nombre completo</Label><Input id="customer-name" name="name" className="mt-1" defaultValue={data.customer.name} required maxLength={120} /></div>
								<div><Label htmlFor="customer-nickname">Nickname</Label><Input id="customer-nickname" name="nickname" className="mt-1" defaultValue={data.customer.nickname ?? ""} maxLength={24} /></div>
								<div><Label htmlFor="customer-phone">Celular</Label><Input id="customer-phone" name="phone" className="mt-1" defaultValue={data.customer.phone ?? ""} placeholder="10 dígitos" /></div>
								<p className="text-xs text-secondary">Confirma que el número pertenece al cliente antes de guardarlo. Se vinculará como acceso a su tarjeta.</p>
								<div><Label htmlFor="customer-email">Correo anterior (opcional)</Label><Input id="customer-email" name="email" type="email" className="mt-1" defaultValue={data.customer.email ?? ""} maxLength={254} /></div>
								<Button type="submit" isLoading={busy}>Guardar cambios</Button>
							</form>
						)}

						{adminMode && data.customer.password_reset_required && <p className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">Recuperación pendiente: el cliente debe cambiar su contraseña temporal al iniciar sesión.</p>}
						{adminMode && data.customer.last_password_reset_at && <p className="mb-3 text-xs text-secondary">Última recuperación: {hora(data.customer.last_password_reset_at)}</p>}
						<div className="flex items-start justify-between gap-3">
							<div className="min-w-0">
								<h2 className="truncate font-serif text-xl">{data.customer.name}</h2>
								<p className="mt-0.5 font-mono text-sm tracking-widest text-secondary">{data.customer.code}</p>
								<p className="mt-1 text-xs text-secondary">{data.customer.nickname ? "@" + data.customer.nickname : "Sin nickname"}{data.customer.phone ? " · " + data.customer.phone : " · Sin celular"}{data.customer.email ? " · " + data.customer.email : ""}</p>
							</div>
							<div className="text-right">
								<p className="font-serif text-4xl leading-none tabular-nums">{data.balance}</p>
								<p className="mt-1 text-sm text-secondary">{Math.abs(data.balance) === 1 ? "sello" : "sellos"}</p>
							</div>
						</div>
						<div className="mt-5 grid grid-cols-3 gap-2">
							{[1, 2, 3].map((n) => (
								<Button key={n} className="h-14 text-base" variant={n === 1 ? "primary" : "tertiary"} disabled={busy} onClick={() => run(() => api("/app-api/stamp", "POST", { customerId: id, amount: n }), `+${sellos(n)}`)}>
									<Plus className="size-4" /> {n}
								</Button>
							))}
						</div>
					</section>

					<section className="mt-5">
						<h3 className="font-serif text-base">Canjear premio</h3>
						<ul className="mt-2 divide-y divide-border-weak overflow-hidden rounded-2xl border border-border bg-surface">
							{data.rewards.map((r) => {
								const ok = data.balance >= r.stamps_cost;
								return (
									<li key={r.id} className="flex items-center gap-3 px-4 py-3">
										<Gift className={`size-4 shrink-0 ${ok ? "text-accent-ink" : "text-tertiary"}`} />
										<div className="min-w-0 flex-1">
											<p className="text-sm font-medium">{r.name}</p>
											<p className="text-xs text-secondary">{sellos(r.stamps_cost)}</p>
										</div>
										<Button variant={ok ? "primary" : "tertiary"} disabled={!ok || busy} onClick={() => run(() => api("/app-api/redeem", "POST", { customerId: id, rewardId: r.id }), `Canjeado: ${r.name}`)}>
											Canjear
										</Button>
									</li>
								);
							})}
							{data.rewards.length === 0 && <li className="px-4 py-5 text-center text-sm text-secondary">No hay premios activos.</li>}
						</ul>
					</section>

					<section className="mt-5">
						<div className="flex items-center justify-between">
							<h3 className="font-serif text-base">Últimos movimientos</h3>
							{data.events.length > 0 && (
								<button type="button" disabled={busy} onClick={() => run(() => api("/app-api/undo", "POST", { customerId: id }), "Movimiento deshecho")} className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary disabled:opacity-50">
									<Undo2 className="size-3.5" /> Deshacer último
								</button>
							)}
						</div>
						{data.events.length === 0 ? (
							<p className="mt-2 rounded-2xl border border-dashed border-border-strong p-5 text-center text-sm text-secondary">Todavía no hay movimientos.</p>
						) : (
							<ul className="mt-2 divide-y divide-border-weak overflow-hidden rounded-2xl border border-border bg-surface">
								{data.events.map((e) => (
									<li key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
										<span className="min-w-0 flex-1 truncate">{eventLabel(e)}</span>
										<span className={`font-medium tabular-nums ${e.amount > 0 ? "text-success-ink" : "text-secondary"}`}>{e.amount > 0 ? `+${e.amount}` : e.amount}</span>
										<span className="text-xs text-tertiary">{hora(e.created_at)}</span>
									</li>
								))}
							</ul>
						)}
					</section>
				</>
			)}
		</div>
	);
}

function Find() {
	const [q, setQ] = useState("");
	const [picked, setPicked] = useState<string | null>(null);
	const term = q.trim();
	const { data: hits, isFetching } = useQuery<Hit[]>({
		queryKey: ["hits", term],
		queryFn: () => apiFetch(`/app-api/customers?q=${encodeURIComponent(term)}`).then((r) => r.json()),
		enabled: term.length >= 2,
	});

	if (picked) return <CustomerPanel id={picked} onBack={() => setPicked(null)} />;

	return (
		<div className="space-y-5">
			<VisitQR />
			<div>
				<Label htmlFor="q">Código, nombre, nickname o celular del cliente</Label>
				<Input id="q" className="mt-2" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej. K7M2QX" />
				<div className="mt-4">
					{term.length < 2 ? (
						<p className="rounded-2xl border border-dashed border-border-strong p-6 text-center text-sm text-secondary">Pídele al cliente su código de 6 letras y escríbelo arriba.</p>
					) : isFetching && !hits ? (
						<div className="h-20 animate-pulse rounded-2xl bg-inset" />
					) : (hits ?? []).length === 0 ? (
						<p className="rounded-2xl border border-dashed border-border-strong p-6 text-center text-sm text-secondary">No encontramos a nadie con “{term}”.</p>
					) : (
						<ul className="divide-y divide-border-weak overflow-hidden rounded-2xl border border-border bg-surface">
							{(hits ?? []).map((h) => (
								<li key={h.id}>
									<button type="button" onClick={() => setPicked(h.id)} className="flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left hover:bg-inset">
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium">{h.name}</p>
											<p className="truncate text-xs text-secondary">
												<span className="font-mono tracking-widest">{h.code}</span>
												{h.nickname ? ` · @${h.nickname}` : ""}{h.phone ? ` · ${h.phone}` : h.email ? ` · ${h.email}` : ""}
											</p>
										</div>
										<span className="text-sm tabular-nums text-secondary">{sellos(h.balance)}</span>
									</button>
								</li>
							))}
						</ul>
					)}
				</div>
			</div>
		</div>
	);
}

// ---------- Clientes registrados (administración) ----------

type Recent = { id: string; name: string; email: string | null; nickname: string | null; phone: string | null; code: string; created_at: string; balance: number; last_visit: string | null };

function CustomersAdmin() {
	const [picked, setPicked] = useState<string | null>(null);
	const { data, isLoading } = useQuery<Recent[]>({ queryKey: ["recent-customers"], queryFn: () => apiFetch("/app-api/customers/recent").then((r) => r.json()) });
	const list = data ?? [];
	if (picked) return <CustomerPanel id={picked} adminMode onBack={() => setPicked(null)} />;
	return (
		<div className="space-y-4">
			<div className="flex items-baseline justify-between">
				<h2 className="font-serif text-lg">Clientes registrados</h2>
				<span className="text-sm tabular-nums text-secondary">{list.length}</span>
			</div>
			{isLoading ? (
				<div className="h-40 animate-pulse rounded-2xl bg-inset" />
			) : list.length === 0 ? (
				<p className="rounded-2xl border border-dashed border-border-strong p-6 text-center text-sm text-secondary">Todavía no se ha registrado nadie en la app de clientes.</p>
			) : (
				<ul className="divide-y divide-border-weak overflow-hidden rounded-2xl border border-border bg-surface">
					{list.map((c) => (
						<li key={c.id} className="flex items-center gap-3 px-4 py-3">
							<button type="button" onClick={() => setPicked(c.id)} className="min-w-0 flex-1 text-left hover:opacity-75">
								<p className="truncate text-sm font-medium">{c.name}</p>
								<p className="truncate text-xs text-secondary">{c.nickname ? "@" + c.nickname : "sin nickname"} · {c.phone ?? c.email ?? "sin celular"} · <span className="font-mono tracking-widest">{c.code}</span></p>
								<p className="text-xs text-tertiary">Registrado {new Date(c.created_at).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}{c.last_visit ? ` · última visita ${hora(c.last_visit)}` : " · sin visitas"}</p>
							</button>
							<span className="text-sm tabular-nums text-secondary">{sellos(c.balance)}</span>
							<button type="button" aria-label={`Abrir ficha de ${c.name}`} onClick={() => setPicked(c.id)} className="rounded-lg p-2 text-secondary hover:bg-inset"><Pencil className="size-4" /></button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

// ---------- Premios (administración) ----------

type Draft = { id: string | null; name: string; description: string; cost: string; active: boolean; imageKey: string | null };
const blankDraft = (): Draft => ({ id: null, name: "", description: "", cost: "5", active: true, imageKey: null });
const COST_CHIPS = [3, 5, 8, 10, 15];

function RewardsAdmin() {
	const qc = useQueryClient();
	const { data: rewards } = useQuery<Reward[]>({ queryKey: ["rewards"], queryFn: () => apiFetch("/app-api/rewards").then((r) => r.json()) });
	const [draft, setDraft] = useState<Draft | null>(null);
	const [busy, setBusy] = useState(false);
	const [confirmId, setConfirmId] = useState<string | null>(null);

	const set = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));

	function edit(r: Reward) {
		setConfirmId(null);
		setDraft({ id: r.id, name: r.name, description: r.description ?? "", cost: String(r.stamps_cost), active: r.active, imageKey: r.image_key });
	}

	async function save() {
		if (!draft) return;
		const cost = Math.round(Number(draft.cost));
		if (!draft.name.trim()) return toast.error("Escribe el nombre del premio");
		if (!(cost >= 1 && cost <= 100)) return toast.error("Los sellos deben ser entre 1 y 100");
		setBusy(true);
		try {
			await api(draft.id ? `/app-api/rewards/${draft.id}` : "/app-api/rewards", draft.id ? "PUT" : "POST", {
				name: draft.name,
				description: draft.description,
				stampsCost: cost,
				active: draft.active,
				imageKey: draft.imageKey,
			});
			await qc.invalidateQueries({ queryKey: ["rewards"] });
			toast.success(draft.id ? "Premio actualizado" : "Premio agregado");
			setDraft(null);
		} catch (e: any) {
			toast.error(e.message);
		} finally {
			setBusy(false);
		}
	}

	async function remove(id: string) {
		setBusy(true);
		try {
			await api(`/app-api/rewards/${id}`, "DELETE");
			await qc.invalidateQueries({ queryKey: ["rewards"] });
			toast("Premio eliminado");
			setDraft(null);
			setConfirmId(null);
		} catch (e: any) {
			toast.error(e.message);
		} finally {
			setBusy(false);
		}
	}

	async function pickImage(file: File) {
		setBusy(true);
		try {
			const key = await uploadImage(file);
			set({ imageKey: key });
		} catch (e: any) {
			toast.error(e.message);
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="space-y-5">
			<div className="flex items-center justify-between">
				<h2 className="font-serif text-lg">Premios</h2>
				{!draft && (
					<Button onClick={() => setDraft(blankDraft())}>
						<Plus className="size-4" /> Nuevo premio
					</Button>
				)}
			</div>

			{draft && (
				<section className="space-y-4 rounded-2xl border border-accent-edge bg-surface p-5">
					<h3 className="font-serif text-base">{draft.id ? "Editar premio" : "Nuevo premio"}</h3>

					<div className="flex items-center gap-4">
						<div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-inset">
							{draft.imageKey ? <PrivateImage imageKey={draft.imageKey} alt="" className="size-full object-cover" /> : <Gift className="size-8 text-tertiary" />}
						</div>
						<div className="min-w-0 flex-1">
							<label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-inset">
								<ImagePlus className="size-4" /> {draft.imageKey ? "Cambiar imagen" : "Subir imagen"}
								<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) pickImage(f); e.target.value = ""; }} />
							</label>
							{draft.imageKey && (
								<button type="button" onClick={() => set({ imageKey: null })} className="mt-2 block text-xs text-secondary hover:text-primary">Quitar imagen</button>
							)}
							<p className="mt-2 text-xs text-tertiary">JPG, PNG, WEBP o GIF, máximo 5 MB.</p>
						</div>
					</div>

					<div className="space-y-2">
						<Label htmlFor="r-name">Nombre</Label>
						<Input id="r-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ej. Tazón de ramen gratis" />
					</div>

					<div className="space-y-2">
						<Label htmlFor="r-desc">Descripción</Label>
						<Textarea id="r-desc" rows={2} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
					</div>

					<div className="space-y-2">
						<Label htmlFor="r-cost">Se desbloquea con</Label>
						<div className="flex items-center gap-2">
							<Input id="r-cost" type="number" inputMode="numeric" min="1" max="100" className="w-28" value={draft.cost} onChange={(e) => set({ cost: e.target.value })} />
							<span className="text-sm text-secondary">sellos</span>
						</div>
						<div className="flex flex-wrap gap-2 pt-1">
							{COST_CHIPS.map((n) => (
								<button key={n} type="button" onClick={() => set({ cost: String(n) })} className={`rounded-full border px-3 py-1 text-xs font-medium ${Number(draft.cost) === n ? "border-accent bg-accent-soft text-accent-ink" : "border-border text-secondary hover:text-primary"}`}>
									{n} sellos
								</button>
							))}
						</div>
					</div>

					<div className="flex items-center justify-between rounded-xl border border-border px-4 py-3">
						<div>
							<p className="text-sm font-medium">Visible para clientes</p>
							<p className="text-xs text-secondary">Si lo apagas, el premio se oculta sin borrarlo.</p>
						</div>
						<Switch checked={draft.active} aria-label="Visible para clientes" onCheckedChange={(v) => set({ active: v })} />
					</div>

					<div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
						{draft.id ? (
							confirmId === draft.id ? (
								<Button variant="tertiary" className="text-error-ink" disabled={busy} onClick={() => remove(draft.id!)}>Confirmar eliminar</Button>
							) : (
								<Button variant="tertiary" className="text-error-ink" disabled={busy} onClick={() => setConfirmId(draft.id)}>
									<Trash2 className="size-4" /> Eliminar
								</Button>
							)
						) : (
							<span />
						)}
						<div className="flex gap-2">
							<Button variant="tertiary" disabled={busy} onClick={() => setDraft(null)}>Cancelar</Button>
							<Button onClick={save} isLoading={busy}>{draft.id ? "Guardar cambios" : "Agregar premio"}</Button>
						</div>
					</div>
				</section>
			)}

			<ul className="divide-y divide-border-weak overflow-hidden rounded-2xl border border-border bg-surface">
				{(rewards ?? []).map((r) => (
					<li key={r.id} className="flex items-center gap-3 px-4 py-3">
						<div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-inset">
							{r.image_key ? <PrivateImage imageKey={r.image_key} alt="" className="size-full object-cover" /> : <Gift className="size-5 text-tertiary" />}
						</div>
						<div className={`min-w-0 flex-1 ${r.active ? "" : "opacity-50"}`}>
							<p className="truncate text-sm font-medium">{r.name}</p>
							<p className="text-xs text-secondary">
								{sellos(r.stamps_cost)}
								{!r.active && " · oculto"}
							</p>
						</div>
						<button type="button" aria-label={`Editar ${r.name}`} onClick={() => edit(r)} className="flex size-9 items-center justify-center rounded-lg text-secondary hover:bg-inset hover:text-primary">
							<Pencil className="size-4" />
						</button>
					</li>
				))}
				{(rewards ?? []).length === 0 && <li className="px-4 py-8 text-center text-sm text-secondary">Aún no hay premios. Agrega el primero.</li>}
			</ul>
		</div>
	);
}

// ---------- Equipo (administración) ----------

function TeamAdmin() {
	const qc = useQueryClient();
	const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => getCurrentUser() });
	const { data: staff } = useQuery<StaffRow[]>({ queryKey: ["staff"], queryFn: () => apiFetch("/app-api/staff").then((r) => r.json()) });
	const [email, setEmail] = useState("");
	const [role, setRole] = useState<"admin" | "staff">("staff");

	async function act(fn: () => Promise<unknown>, ok?: string) {
		try {
			await fn();
			await qc.invalidateQueries({ queryKey: ["staff"] });
			if (ok) toast.success(ok);
		} catch (e: any) {
			toast.error(e.message);
		}
	}

	return (
		<div className="space-y-5">
			<h2 className="font-serif text-lg">Equipo</h2>
			<ul className="divide-y divide-border-weak overflow-hidden rounded-2xl border border-border bg-surface">
				{(staff ?? []).map((s) => (
					<li key={s.email} className="flex items-center gap-3 px-4 py-3">
						<div className="min-w-0 flex-1">
							<p className="truncate text-sm font-medium">{s.name || s.email}</p>
							<p className="truncate text-xs text-secondary">
								{s.name ? `${s.email} · ` : ""}
								{s.role === "admin" ? "Administración" : "Caja"}
								{s.joined ? "" : " · aún no ha entrado"}
							</p>
						</div>
						{s.email.toLowerCase() !== (me?.email ?? "").toLowerCase() && (
							<Button variant="tertiary" onClick={() => act(() => api(`/app-api/staff?email=${encodeURIComponent(s.email)}`, "DELETE"), "Persona quitada")}>
								Quitar
							</Button>
						)}
					</li>
				))}
			</ul>
			<div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_9rem_auto]">
				<Input aria-label="Correo de la persona" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="correo@ejemplo.com" />
				<Select value={role} onValueChange={(v) => setRole(v as "admin" | "staff")}>
					<SelectTrigger aria-label="Rol">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="staff">Caja</SelectItem>
						<SelectItem value="admin">Administración</SelectItem>
					</SelectContent>
				</Select>
				<Button onClick={() => act(async () => { await api("/app-api/staff", "POST", { email, role }); setEmail(""); }, "Persona agregada")}>
					<Plus className="size-4" /> Agregar
				</Button>
			</div>
		</div>
	);
}

// ---------- Pantalla principal ----------

export default function HomePage() {
	const [tab, setTab] = useState<Tab>("stamps");
	const { data: access, isLoading } = useQuery<{ role: "admin" | "staff" | null }>({ queryKey: ["access"], queryFn: () => apiFetch("/app-api/access").then((r) => r.json()) });
	const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => getCurrentUser() });
	const isAdmin = access?.role === "admin";

	const tabs: [Tab, string][] = isAdmin
		? [
				["stamps", "Sellos"],
				["customers", "Clientes"],
				["rewards", "Premios"],
				["team", "Equipo"],
				["orders", "Pedidos"],
				["menu", "Menú"],
			]
		: [["stamps", "Sellos"], ["orders", "Pedidos"]];

	return (
		<div className="keiken-admin-shell mx-auto w-full max-w-xl px-4 pb-16 pt-5">
			<header className="keiken-header -mx-4 -mt-5 mb-5 flex items-center justify-between gap-3 px-5 py-5">
				<div>
					<p className="font-serif text-[11px] tracking-[0.3em] text-accent-ink">会計</p>
					<h1 className="font-serif text-2xl tracking-tight">Caja</h1>
				</div>
				<ProfileMenu variant="avatar" />
			</header>

			{isLoading ? (
				<div className="mt-6 h-40 animate-pulse rounded-2xl bg-inset" />
			) : !access?.role ? (
				<div className="mt-8 rounded-2xl border border-border bg-surface p-6 text-center">
					<p className="font-serif text-lg">Todavía no tienes acceso</p>
					<p className="mt-1 text-sm text-secondary">
						Pide a la administración que agregue tu correo{me?.email ? ` (${me.email})` : ""} y vuelve a abrir esta página.
					</p>
				</div>
			) : (
				<>
					{tabs.length > 1 && (
						<div className="mt-5 flex gap-1 rounded-lg border border-border bg-surface p-0.5" role="tablist">
							{tabs.map(([k, label]) => (
								<button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-9 flex-1 rounded-md text-sm font-medium ${tab === k ? "bg-accent-soft text-accent-ink" : "text-secondary hover:text-primary"}`}>
									{label}
								</button>
							))}
						</div>
					)}
					<div className="mt-5">
						{tab === "customers" && isAdmin ? <CustomersAdmin /> : tab === "rewards" && isAdmin ? <RewardsAdmin /> : tab === "team" && isAdmin ? <TeamAdmin /> : tab === "orders" ? <OrdersAdmin /> : tab === "menu" && isAdmin ? <MenuAdmin /> : <Find />}
					</div>
				</>
			)}
		</div>
	);
}
