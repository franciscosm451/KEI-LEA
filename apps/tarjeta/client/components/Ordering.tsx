import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../../shared/api";
import { PrivateImage } from "../../../shared/PrivateImage";
import { toast } from "./Toast";

type Category = { id: string; name: string };
type Item = { id: string; category_id: string | null; name: string; description: string | null; price_cents: number; image_key: string | null; options: string[] };
type Zone = { id: string; name: string; fee_cents: number };
type MenuData = { categories: Category[]; items: Item[]; zones: Zone[]; settings: { whatsapp_phone: string | null; pickup_enabled: boolean; delivery_enabled: boolean; minimum_order_cents: number } };
type CartLine = { item: Item; quantity: number; options: string[] };
const money = (n: number) => "$" + (n / 100).toFixed(2);

async function api(path: string, method = "GET", body?: unknown) {
  const res = await apiFetch(path, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "No se pudo completar");
  return data;
}

export function CustomerOrdering() {
  const { data, isLoading, error } = useQuery<MenuData>({ queryKey: ["order-menu"], queryFn: () => api("/app-api/menu") });
  const [cart, setCart] = useState<CartLine[]>([]);
  const [category, setCategory] = useState("all");
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [zoneId, setZoneId] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const subtotal = useMemo(() => cart.reduce((sum, line) => sum + line.item.price_cents * line.quantity, 0), [cart]);
  const zone = data?.zones.find((z) => z.id === zoneId);
  const total = subtotal + (fulfillment === "delivery" ? zone?.fee_cents ?? 0 : 0);

  function add(item: Item, options: string[] = []) {
    const key = item.id + ":" + [...options].sort().join("|");
    setCart((current) => {
      const found = current.find((line) => line.item.id + ":" + [...line.options].sort().join("|") === key);
      return found ? current.map((line) => line === found ? { ...line, quantity: Math.min(20, line.quantity + 1) } : line) : [...current, { item, quantity: 1, options }];
    });
  }
  function change(line: CartLine, delta: number) {
    setCart((current) => current.map((entry) => entry === line ? { ...entry, quantity: entry.quantity + delta } : entry).filter((entry) => entry.quantity > 0));
  }

  async function checkout() {
    if (!cart.length) return;
    if (fulfillment === "delivery" && (!zoneId || address.trim().length < 5)) return toast.error("Selecciona tu zona y escribe tu dirección.");
    setBusy(true);
    try {
      const result = await api("/app-api/orders", "POST", {
        fulfillmentType: fulfillment, deliveryZoneId: zoneId, deliveryAddress: address,
        deliveryNotes: notes, items: cart.map((line) => ({ id: line.item.id, quantity: line.quantity, selectedOptions: line.options })),
      });
      setCart([]);
      toast.success("Pedido #" + result.orderNumber + " guardado en KEI-LEA Caja.");
      if (result.whatsappUrl) window.location.assign(result.whatsappUrl);
      else toast("El pedido quedó registrado. Contacta a KEIKEN para confirmar por WhatsApp.");
    } catch (e: any) {
      toast.error(e.message);
    } finally { setBusy(false); }
  }

  if (isLoading) return <section className="rounded-2xl border border-border bg-surface p-5 text-sm text-secondary">Cargando menú…</section>;
  if (error || !data) return <section className="rounded-2xl border border-border bg-surface p-5 text-sm text-secondary">No pudimos cargar el menú. Intenta de nuevo más tarde.</section>;

  return <div className="space-y-5">
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="font-serif text-xl">Pide en KEIKEN</h2>
      <p className="mt-1 text-sm text-secondary">Elige tus favoritos y confirma tu pedido por WhatsApp.</p>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setCategory("all")} className={`shrink-0 rounded-full px-4 py-2 text-sm ${category === "all" ? "bg-accent text-white" : "bg-inset text-secondary"}`}>Todo</button>
        {data.categories.map((c) => <button key={c.id} onClick={() => setCategory(c.id)} className={`shrink-0 rounded-full px-4 py-2 text-sm ${category === c.id ? "bg-accent text-white" : "bg-inset text-secondary"}`}>{c.name}</button>)}
      </div>
    </section>
    <div className="grid grid-cols-2 gap-3">
      {data.items.filter((item) => category === "all" || item.category_id === category).map((item) => <article key={item.id} className="overflow-hidden rounded-2xl border border-border bg-surface">
        {item.image_key ? <PrivateImage imageKey={item.image_key} alt={item.name} className="aspect-[4/3] w-full object-cover" /> : <div className="flex aspect-[4/3] items-center justify-center bg-inset text-sm text-tertiary">KEIKEN</div>}
        <div className="p-3"><h3 className="font-medium leading-snug">{item.name}</h3>{item.description && <p className="mt-1 line-clamp-2 text-xs text-secondary">{item.description}</p>}
          <p className="mt-2 font-semibold">{money(item.price_cents)}</p>
          {item.options?.length ? <details className="mt-2 text-xs"><summary className="cursor-pointer text-secondary">Personalizar</summary><Options item={item} onAdd={(opts) => add(item, opts)} /></details> : null}
          <button onClick={() => add(item)} className="mt-3 w-full rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-white">Agregar</button>
        </div>
      </article>)}
      {data.items.length === 0 && <p className="col-span-2 rounded-xl border border-dashed border-border p-6 text-center text-sm text-secondary">Pronto publicaremos nuestro menú.</p>}
    </div>
    {cart.length > 0 && <section className="rounded-2xl border border-accent-edge bg-surface p-4">
      <h2 className="font-serif text-lg">Tu pedido</h2>
      <ul className="mt-3 divide-y divide-border">
        {cart.map((line, i) => <li key={line.item.id + line.options.join("-") + i} className="flex items-center gap-2 py-3">
          <div className="min-w-0 flex-1"><p className="text-sm font-medium">{line.item.name}</p>{line.options.length > 0 && <p className="text-xs text-secondary">{line.options.join(", ")}</p>}<p className="text-xs text-secondary">{money(line.item.price_cents * line.quantity)}</p></div>
          <button onClick={() => change(line, -1)} className="size-8 rounded-full bg-inset">−</button><span className="w-5 text-center text-sm tabular-nums">{line.quantity}</span><button onClick={() => change(line, 1)} className="size-8 rounded-full bg-inset">+</button>
        </li>)}
      </ul>
      <div className="mt-3 space-y-2 border-t border-border pt-3">
        <p className="text-sm font-medium">¿Cómo lo recibes?</p>
        <div className="grid grid-cols-2 gap-2">
          {data.settings.pickup_enabled && <button onClick={() => setFulfillment("pickup")} className={`rounded-xl border p-3 text-sm ${fulfillment === "pickup" ? "border-accent bg-accent-soft" : "border-border"}`}>Recoger en local</button>}
          {data.settings.delivery_enabled && <button onClick={() => setFulfillment("delivery")} className={`rounded-xl border p-3 text-sm ${fulfillment === "delivery" ? "border-accent bg-accent-soft" : "border-border"}`}>Envío a domicilio</button>}
        </div>
        {fulfillment === "delivery" && <div className="space-y-2">
          <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="w-full rounded-xl border border-border bg-background p-3 text-sm"><option value="">Selecciona tu zona</option>{data.zones.map((z) => <option key={z.id} value={z.id}>{z.name} · {money(z.fee_cents)}</option>)}</select>
          <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número, colonia y referencias" rows={2} className="w-full rounded-xl border border-border bg-background p-3 text-sm" />
        </div>}
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notas para tu pedido (opcional)" rows={2} className="w-full rounded-xl border border-border bg-background p-3 text-sm" />
        <div className="flex justify-between text-sm"><span>Subtotal</span><span>{money(subtotal)}</span></div>
        {fulfillment === "delivery" && <div className="flex justify-between text-sm"><span>Envío</span><span>{money(zone?.fee_cents ?? 0)}</span></div>}
        <div className="flex justify-between border-t border-border pt-2 font-semibold"><span>Total</span><span>{money(total)}</span></div>
        {subtotal < data.settings.minimum_order_cents && <p className="text-xs text-secondary">Pedido mínimo: {money(data.settings.minimum_order_cents)}</p>}
        <button disabled={busy || subtotal < data.settings.minimum_order_cents || (fulfillment === "delivery" && (!zoneId || address.trim().length < 5))} onClick={checkout} className="w-full rounded-xl bg-accent px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Guardando pedido…" : "Confirmar pedido por WhatsApp"}</button>
        <p className="text-center text-[11px] text-tertiary">Primero registramos tu pedido en Caja; después abrimos WhatsApp para confirmar.</p>
      </div>
    </section>}
  </div>;
}

function Options({ item, onAdd }: { item: Item; onAdd: (options: string[]) => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  return <div className="mt-2 space-y-2">{item.options.map((option) => <label key={option} className="flex items-center gap-2"><input type="checkbox" checked={selected.includes(option)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, option] : s.filter((x) => x !== option))} />{option}</label>)}<button onClick={() => { onAdd(selected); setSelected([]); }} className="rounded-lg bg-inset px-3 py-2 font-medium">Agregar personalizado</button></div>;
}
