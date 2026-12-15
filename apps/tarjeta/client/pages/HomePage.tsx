import { apiFetch } from "../../../shared/api";
import { PrivateImage } from "../../../shared/PrivateImage";
import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import jsQR from "jsqr";
import { Gift, QrCode, X } from "lucide-react";
import { ProfileMenu } from "../components/ProfileMenu";
import { CustomerOrdering } from "../components/Ordering";
import { toast } from "../components/Toast";

type Reward = { id: string; name: string; description: string | null; stamps_cost: number; image_key: string | null };
type EventRow = { id: string; kind: "stamp" | "redeem" | "visit"; amount: number; reward_name: string | null; created_at: string };
type Card = { customer: { id: string; name: string; nickname?: string | null; phone?: string | null; code: string; avatar_key: string | null } | null; balance: number; rewards: Reward[]; events: EventRow[] };

async function loadCard(): Promise<Card> {
	return apiFetch("/app-api/card").then((r) => r.json());
}

async function api(path: string, method: string, body?: unknown) {
	const res = await apiFetch(path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || "No se pudo completar");
	return data;
}

const sellos = (n: number) => `${n} ${Math.abs(n) === 1 ? "sello" : "sellos"}`;
const fmt = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
const eventLabel = (e: EventRow) => (e.kind === "stamp" ? "Sello" : e.kind === "visit" ? "Visita por QR" : `Canje: ${e.reward_name ?? "premio"}`);
const mascotForStamp = (id: string, index: number): "cat" | "dog" => {
  let hash = 2166136261;
  for (const char of `${id}:${index}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % 2 === 0 ? "cat" : "dog";
};

function MascotStamp({ mascot }: { mascot: "cat" | "dog" }) {
  return mascot === "cat" ? (
    <svg viewBox="0 0 100 100" role="img" aria-label="Mascota gato KEIKEN" className="h-[82%] w-[82%]">
      <path d="M17 42 19 10 42 25 Q50 22 58 25 L81 10 83 43 Q92 57 86 76 Q78 94 50 94 Q22 94 14 76 Q8 57 17 42Z" fill="#8d8b88" stroke="#282522" strokeWidth="5" strokeLinejoin="round"/>
      <path d="M24 29 23 17 38 29M76 29 77 17 62 29" fill="#f2b6b1" stroke="#282522" strokeWidth="3" strokeLinejoin="round"/>
      <path d="M27 38 38 31M44 29 48 37M56 37 61 29M67 31 74 38" stroke="#55514e" strokeWidth="4" strokeLinecap="round"/>
      <path d="M22 55 Q30 45 39 54M61 54 Q70 45 78 55" fill="none" stroke="#282522" strokeWidth="5" strokeLinecap="round"/>
      <path d="M38 67 Q50 77 62 67" fill="none" stroke="#282522" strokeWidth="4" strokeLinecap="round"/>
      <path d="M47 60 Q50 56 53 60 Q50 65 47 60" fill="#282522"/>
      <circle cx="31" cy="68" r="6" fill="#efaaa9"/><circle cx="69" cy="68" r="6" fill="#efaaa9"/>
      <path d="M14 77 Q24 70 34 83M66 83 Q76 70 86 77" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round"/>
    </svg>
  ) : (
    <svg viewBox="0 0 100 100" role="img" aria-label="Mascota perro KEIKEN" className="h-[82%] w-[82%]">
      <path d="M18 42 Q5 12 14 7 Q30 5 39 31 Q50 25 61 31 Q72 5 87 7 Q96 13 82 44 Q92 62 84 80 Q73 96 50 94 Q27 96 16 80 Q8 62 18 42Z" fill="#292725" stroke="#282522" strokeWidth="5" strokeLinejoin="round"/>
      <path d="M17 18 Q20 12 34 35 L25 49 Q16 40 17 18ZM83 18 Q80 12 66 35 L75 49 Q84 40 83 18Z" fill="#efb6b0"/>
      <path d="M47 30 Q50 25 54 30 L59 59 Q50 68 41 59Z" fill="#fff"/>
      <path d="M29 54 Q37 46 43 55M57 55 Q65 46 73 54" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round"/>
      <path d="M29 48 Q36 39 43 47M57 47 Q64 39 71 48" fill="none" stroke="#d8ad78" strokeWidth="6" strokeLinecap="round"/>
      <ellipse cx="50" cy="65" rx="7" ry="5" fill="#292725"/>
      <path d="M50 70 Q47 78 40 74M50 70 Q53 78 60 74" fill="none" stroke="#292725" strokeWidth="3" strokeLinecap="round"/>
      <circle cx="31" cy="69" r="5" fill="#efaaa9"/><circle cx="69" cy="69" r="5" fill="#efaaa9"/>
    </svg>
  );
}

// Lee el QR con la cámara del teléfono (funciona en iPhone y Android, sin depender del navegador)
function ScanPanel({ onClose }: { onClose: () => void }) {
	const qc = useQueryClient();
	const videoRef = useRef<HTMLVideoElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const handled = useRef(false);
	const [err, setErr] = useState<string | null>(null);
	const [ready, setReady] = useState(false);

	async function submit(raw: string) {
		if (handled.current) return;
		handled.current = true;
		try {
			await api("/app-api/visit", "POST", { token: raw });
			await qc.invalidateQueries({ queryKey: ["card"] });
			toast.success("¡Visita registrada! +1 sello");
			onClose();
		} catch (e: any) {
			setErr(e.message);
			handled.current = false;
		}
	}

	useEffect(() => {
		let stream: MediaStream | null = null;
		let timer: number | undefined;
		let stopped = false;
		(async () => {
			try {
				stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
				if (!videoRef.current || stopped) return;
				videoRef.current.srcObject = stream;
				await videoRef.current.play();
				setReady(true);
				const canvas = canvasRef.current;
				const ctx = canvas?.getContext("2d", { willReadFrequently: true });
				if (!canvas || !ctx) return;
				timer = window.setInterval(() => {
					const v = videoRef.current;
					if (!v || handled.current || v.readyState < 2 || !v.videoWidth) return;
					const w = 480;
					const h = Math.round(v.videoHeight * (w / v.videoWidth));
					canvas.width = w;
					canvas.height = h;
					ctx.drawImage(v, 0, 0, w, h);
					const img = ctx.getImageData(0, 0, w, h);
					const code = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
					if (code?.data) submit(code.data);
				}, 250);
			} catch {
				setErr("No pudimos abrir la cámara. Revisa que la app tenga permiso para usar la cámara.");
			}
		})();
		return () => {
			stopped = true;
			if (timer) clearInterval(timer);
			stream?.getTracks().forEach((t) => t.stop());
		};
	}, []);

	return (
		<section className="rounded-2xl border border-accent-edge bg-surface p-4">
			<div className="flex items-center justify-between">
				<p className="font-serif text-base">Escanea el QR de la caja</p>
				<button type="button" aria-label="Cerrar" onClick={onClose} className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-inset">
					<X className="size-4" />
				</button>
			</div>
			<div className="relative mt-3 aspect-square w-full overflow-hidden rounded-xl bg-inset">
				<video ref={videoRef} playsInline muted className="size-full object-cover" />
				{ready && <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-accent" />}
				<canvas ref={canvasRef} className="hidden" />
			</div>
			{!ready && !err && <p className="mt-3 text-center text-sm text-secondary">Abriendo la cámara…</p>}
			{ready && !err && <p className="mt-3 text-center text-sm text-secondary">Acerca el QR al recuadro.</p>}
			{err && <p className="mt-3 text-sm text-error-ink">{err}</p>}
			<p className="mt-3 text-center text-xs text-tertiary">El QR vale 3 minutos y se usa una sola vez.</p>
		</section>
	);
}

export default function HomePage() {
	const qc = useQueryClient();
	const [activeSection, setActiveSection] = useState<"card" | "menu">("card");
	const [scanning, setScanning] = useState(false);
	const [joinAttempt, setJoinAttempt] = useState(0);
	const [joinError, setJoinError] = useState<string | null>(null);
	const joining = useRef(false);
	const { data: card, isLoading, isError } = useQuery<Card>({ queryKey: ["card"], queryFn: loadCard });

	// Primera vez que entra: se crea su tarjeta con el correo con el que inició sesión
	useEffect(() => {
		if (!card || card.customer || joining.current) return;
		joining.current = true;
		setJoinError(null);
		(async () => {
			try {
				const response = await apiFetch("/app-api/join", { method: "POST" });
				const result = await response.json().catch(() => ({}));
				if (!response.ok) throw new Error(result.error || "No se pudo vincular tu tarjeta.");
				await qc.invalidateQueries({ queryKey: ["card"] });
				const refreshed = await qc.fetchQuery({ queryKey: ["card"], queryFn: loadCard });
				if (!refreshed.customer) throw new Error("La cuenta se validó, pero no encontramos una tarjeta vinculada. Intenta de nuevo o contacta al personal.");
			} catch (error) {
				const message = error instanceof Error ? error.message : "No se pudo conectar con tu tarjeta.";
				setJoinError(message);
				toast.error(message);
			} finally {
				joining.current = false;
			}
		})();
	}, [card, qc, joinAttempt]);

	const rewards = card?.rewards ?? [];
	const balance = card?.balance ?? 0;
	const slots = Math.max(10, ...rewards.map((r) => r.stamps_cost));
	const milestones = new Set(rewards.map((r) => r.stamps_cost));
	const next = rewards.find((r) => r.stamps_cost > balance);
	const ready = rewards.filter((r) => r.stamps_cost <= balance);
	const firstName = card?.customer?.nickname || card?.customer?.name.split(" ")[0];
  const earnedMarks = [...(card?.events ?? [])]
    .filter((event) => (event.kind === "stamp" || event.kind === "visit") && event.amount > 0)
    .reverse()
    .flatMap((event) => Array.from({ length: event.amount }, (_, index) => mascotForStamp(event.id, index)))
    .slice(-slots);

	return (
		<div className="keiken-page mx-auto w-full max-w-md pb-16">
			<header className="keiken-header rounded-b-[2rem] px-5 pb-7 pt-6 text-white">
				<div className="flex items-center justify-between gap-3">
					<div>
						<p className="font-serif text-[11px] tracking-[0.35em] opacity-80">マンガカフェ · ラーメン</p>
						<h1 className="mt-1 font-serif text-3xl tracking-tight">KEIKEN</h1>
						<p className="mt-1 text-[10px] font-semibold tracking-[0.22em] text-white/75">MANGA CAFÉ & RAMEN</p>
					</div>
					{/* La foto de perfil se administra desde el menú de cuenta. */}
					<ProfileMenu variant="avatar" avatarKey={card?.customer?.avatar_key ?? null} />
				</div>
				{firstName && <p className="mt-4 text-sm text-white">Hola, {card?.customer?.name}. ¡Bienvenido de vuelta!</p>}
			</header>

			<nav aria-label="Secciones de KEIKEN Kado" className="sticky top-0 z-30 grid grid-cols-2 gap-1 border-b border-[#ded5c7] bg-[#f5f0e7]/95 px-4 py-3 backdrop-blur">
				<button type="button" onClick={() => setActiveSection("card")} aria-current={activeSection === "card" ? "page" : undefined} className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold transition ${activeSection === "card" ? "bg-[#292621] text-[#fff9ef] shadow-sm" : "text-[#6e655a] hover:bg-[#eae2d6]"}`}><Gift className="size-4" />Mi tarjeta</button>
				<button type="button" onClick={() => setActiveSection("menu")} aria-current={activeSection === "menu" ? "page" : undefined} className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold transition ${activeSection === "menu" ? "bg-[#a64e43] text-white shadow-sm" : "text-[#6e655a] hover:bg-[#eae2d6]"}`}><span aria-hidden="true">丼</span>Pedir</button>
			</nav>

			<div className="space-y-4 px-4 pt-5">
				{activeSection === "menu" ? (
					<div className="-mx-4 -mt-5"><CustomerOrdering /></div>
				) : isLoading ? (
					<div className="space-y-4">
						<div className="h-72 animate-pulse rounded-2xl bg-inset" />
						<div className="h-24 animate-pulse rounded-2xl bg-inset" />
					</div>
				) : isError ? (
					<p className="mt-10 text-center text-sm text-secondary">No pudimos cargar tu tarjeta. Intenta de nuevo en un momento.</p>
				) : !card?.customer ? (
					<section className="mt-5 rounded-2xl border border-border bg-surface p-6 text-center">
						<p className="font-serif text-lg">No encontramos tu tarjeta</p>
						<p className="mt-2 text-sm text-secondary">{joinError ?? "Estamos verificando tu cuenta y buscando una tarjeta asociada."}</p>
						<button type="button" onClick={() => setJoinAttempt((value) => value + 1)} disabled={joining.current} className="mt-4 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg disabled:opacity-50">Volver a intentar</button>
					</section>
				) : (
					<>
						<section className="keiken-stamp-card rounded-2xl p-5">
							<div className="keiken-stamp-summary flex items-end justify-between">
								<div>
									<p className="text-xs tracking-widest text-secondary">TIENES:</p>
									<p className="font-serif text-4xl tracking-tight">{balance} <span className="text-base">SELLO{balance===1?"":"S"}</span></p>
								</div>
								<p className="max-w-[55%] text-right text-sm text-secondary">
									{ready.length > 0 && next
										? `Ya puedes canjear un premio. Para el siguiente te faltan ${next.stamps_cost - balance}.`
										: ready.length > 0
											? "Ya puedes canjear un premio."
											: next
												? `Te faltan ${next.stamps_cost - balance} para ${next.name}.`
												: "Pronto habrá premios."}
								</p>
							</div>

							<div className="keiken-stamp-grid mt-4 grid grid-cols-5 gap-2.5">
								{Array.from({ length: slots }, (_, i) => {
									const n = i + 1;
									const filled = n <= balance;
									return (
										<div key={n} className="relative">
											<div className={`keiken-stamp flex aspect-square items-center justify-center rounded-full border-2 font-serif ${filled ? "border-accent bg-accent text-accent-fg" : "border-dashed border-border-strong text-tertiary"}`}>
												{filled ? <span className="flex h-full w-full items-center justify-center" aria-label={`Sello ${n}`}><MascotStamp mascot={earnedMarks[n - 1] ?? "cat"} /></span> : <span className="text-xs tabular-nums">{n}</span>}
											</div>
											{milestones.has(n) && (
												<span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full border border-border bg-raised text-accent-ink shadow-sm">
													<Gift className="size-3" aria-label="Premio" />
												</span>
											)}
										</div>
									);
								})}
							</div>
							{balance > slots && <p className="mt-3 text-xs text-secondary">+{balance - slots} sellos extra guardados</p>}
						</section>

						{scanning ? (
							<ScanPanel onClose={() => setScanning(false)} />
						) : (
							<button type="button" onClick={() => setScanning(true)} className="keiken-scan-button flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 py-4 font-medium text-white hover:opacity-95">
								<QrCode className="size-5" /> Escanear QR de visita
							</button>
						)}

						<section className="rounded-2xl border border-border bg-surface p-5 text-center">
							<p className="text-xs tracking-widest text-tertiary">TU CÓDIGO</p>
							<p className="mt-1 font-mono text-3xl font-semibold tracking-[0.25em] [text-indent:0.25em]">{card.customer.code}</p>
							<p className="mt-2 text-sm text-secondary">Díctalo en caja si no puedes escanear el QR.</p>
						</section>

						<section className="keiken-section">
							<h2 className="font-serif text-lg">Premios</h2>
							{rewards.length === 0 ? (
								<p className="mt-2 rounded-2xl border border-dashed border-border-strong p-6 text-center text-sm text-secondary">Pronto habrá premios aquí.</p>
							) : (
								<ul className="mt-3 grid grid-cols-2 gap-3">
									{rewards.map((r) => {
										const ok = r.stamps_cost <= balance;
										return (
											<li key={r.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface">
												{r.image_key ? (
													<PrivateImage imageKey={r.image_key} alt={r.name} className="aspect-[4/3] w-full object-cover" />
												) : (
													<div className="flex aspect-[4/3] items-center justify-center bg-inset text-tertiary">
														<Gift className="size-8" />
													</div>
												)}
												<div className="flex flex-1 flex-col p-3">
													<p className="font-serif text-sm leading-snug">{r.name}</p>
													{r.description && <p className="mt-1 line-clamp-2 text-xs text-secondary">{r.description}</p>}
													<div className="mt-auto pt-3">
														{ok ? (
															<span className="inline-block rounded-full bg-success-weak px-2.5 py-0.5 text-xs font-medium text-success-ink">Pídelo en caja</span>
														) : (
															<span className="text-xs text-secondary">Faltan {r.stamps_cost - balance} · {sellos(r.stamps_cost)}</span>
														)}
													</div>
												</div>
											</li>
										);
									})}
								</ul>
							)}
						</section>


						<section className="keiken-section">
							<h2 className="font-serif text-lg">Movimientos</h2>
							{card.events.length === 0 ? (
								<p className="mt-2 rounded-2xl border border-dashed border-border-strong p-6 text-center text-sm text-secondary">Aún no tienes sellos. ¡Escanea el QR en tu próxima visita!</p>
							) : (
								<ul className="mt-2 divide-y divide-border-weak overflow-hidden rounded-2xl border border-border bg-surface">
									{card.events.map((e) => (
										<li key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm">
											<span className="min-w-0 flex-1 truncate">{eventLabel(e)}</span>
											<span className={`font-medium tabular-nums ${e.amount > 0 ? "text-success-ink" : "text-secondary"}`}>{e.amount > 0 ? `+${e.amount}` : e.amount}</span>
											<span className="w-14 text-right text-xs text-tertiary">{fmt(e.created_at)}</span>
										</li>
									))}
								</ul>
							)}
						</section>
					</>
				)}
			</div>
		</div>
	);
}
