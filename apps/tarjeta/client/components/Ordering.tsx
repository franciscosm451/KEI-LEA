import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../../shared/api";
import { PrivateImage } from "../../../shared/PrivateImage";
import { toast } from "./Toast";
import { ArrowUpRight, ChevronDown, Minus, Plus, ShoppingBag, Soup } from "lucide-react";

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
  const [customizing, setCustomizing] = useState<string | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const subtotal = useMemo(() => cart.reduce((sum, line) => sum + line.item.price_cents * line.quantity, 0), [cart]);
  const zone = data?.zones.find((z) => z.id === zoneId);
  const total = subtotal + (fulfillment === "delivery" ? zone?.fee_cents ?? 0 : 0);
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  function add(item: Item, options: string[] = []) {
    const key = item.id + ":" + [...options].sort().join("|");
    setCart((current) => {
      const found = current.find((line) => line.item.id + ":" + [...line.options].sort().join("|") === key);
      return found ? current.map((line) => line === found ? { ...line, quantity: Math.min(20, line.quantity + 1) } : line) : [...current, { item, quantity: 1, options }];
    });
    setCustomizing(null); setSelectedOptions([]);
    toast.success(item.name + " agregado");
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
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }

  if (isLoading) return <section className="rounded-3xl border border-[#ded5c7] bg-[#f5f0e7] p-6 text-sm text-[#766d62]">Preparando nuestro menú…</section>;
  if (error || !data) return <section className="rounded-3xl border border-[#ded5c7] bg-[#f5f0e7] p-6 text-sm text-[#766d62]">No pudimos cargar el menú. Intenta de nuevo más tarde.</section>;

  const visibleItems = data.items.filter((item) => category === "all" || item.category_id === category);

  return <div className="space-y-5 text-[#282521]">
    <section className="relative isolate overflow-hidden rounded-[1.8rem] bg-[#211f1b] px-5 pb-6 pt-6 text-[#f7f0e5] shadow-sm">
      <div className="pointer-events-none absolute -right-8 -top-10 h-48 w-48 rounded-full border border-[#f1e7d6]/10" />
      <div className="pointer-events-none absolute -right-2 -top-4 h-36 w-36 rounded-full border border-[#f1e7d6]/10" />
      <div className="relative flex items-center justify-between">
        <span className="text-[10px] font-semibold tracking-[.32em] text-[#d9a29a]">経験 · MANGA CAFÉ & RAMEN</span>
        <span className="rounded-full border border-[#f7f0e5]/20 px-3 py-1 text-[10px] tracking-widest">ご注文</span>
      </div>
      <div className="relative mt-6 flex items-end justify-between gap-3">
        <div className="max-w-[78%]">
          <p className="font-serif text-[2.65rem] leading-[.95] tracking-tight">Un bowl.<br/>Tu momento.</p>
          <p className="mt-3 max-w-[17rem] text-xs leading-relaxed text-[#d0c6b8]">Ramen, bebidas y antojos preparados para disfrutar a tu manera.</p>
        </div>
        <div className="mb-1 flex size-14 shrink-0 items-center justify-center rounded-full border border-[#d9a29a]/60 text-[#d9a29a]">
          <Soup className="size-7" strokeWidth={1.25}/>
        </div>
      </div>
      <div className="relative mt-6 flex items-center gap-2 border-t border-white/15 pt-3 text-[9px] tracking-[.2em] text-[#d0c6b8]">
        <span>HECHO CON CALMA</span><span className="h-px flex-1 bg-white/20"/><span>RAMEN · TEA · MORE</span>
      </div>
    </section>

    <section className="space-y-3">
      <div className="flex items-end justify-between px-1">
        <div><p className="text-[10px] font-semibold tracking-[.25em] text-[#a34d43]">DESCUBRE</p><h2 className="mt-1 font-serif text-2xl">Nuestro menú</h2></div>
        <span className="pb-1 text-[10px] tracking-widest text-[#887e72]">{data.items.length} OPCIONES</span>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        <button onClick={() => setCategory("all")} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition ${category === "all" ? "border-[#282521] bg-[#282521] text-[#fff9ef]" : "border-[#d9d0c3] bg-[#f5f0e7] text-[#645c52]"}`}>Todo</button>
        {data.categories.map((c) => <button key={c.id} onClick={() => setCategory(c.id)} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition ${category === c.id ? "border-[#282521] bg-[#282521] text-[#fff9ef]" : "border-[#d9d0c3] bg-[#f5f0e7] text-[#645c52]"}`}>{c.name}</button>)}
      </div>
    </section>

    <div className="grid grid-cols-2 gap-3">
      {visibleItems.map((item, index) => <article key={item.id} className="group overflow-hidden rounded-[1.35rem] border border-[#e2d9cc] bg-[#faf7f0] shadow-[0_3px_14px_rgba(50,40,25,.045)]">
        <div className="relative overflow-hidden bg-[#e8dfd1]">
          {item.image_key ? <PrivateImage imageKey={item.image_key} alt={item.name} className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.03]"/> : <div className="flex aspect-[4/3] items-center justify-center text-[#a49a8b]"><Soup className="size-10" strokeWidth={1}/></div>}
          <span className="absolute left-2 top-2 rounded-full bg-[#211f1b]/85 px-2.5 py-1 text-[9px] font-semibold tracking-widest text-[#f7f0e5]">{String(index+1).padStart(2,"0")}</span>
        </div>
        <div className="p-3">
          <h3 className="font-serif text-[15px] leading-tight">{item.name}</h3>
          {item.description && <p className="mt-1.5 line-clamp-2 min-h-8 text-[10px] leading-relaxed text-[#81776b]">{item.description}</p>}
          <div className="mt-3 flex items-center justify-between gap-1">
            <p className="text-sm font-bold tabular-nums">{money(item.price_cents)}</p>
            {item.options?.length ? <button onClick={() => {setCustomizing(customizing === item.id ? null : item.id);setSelectedOptions([]);}} aria-label={"Personalizar "+item.name} className="flex size-8 items-center justify-center rounded-full border border-[#c9bfb0] text-[#574e43]"><ChevronDown className="size-4"/></button> : <button onClick={() => add(item)} aria-label={"Agregar "+item.name} className="flex size-8 items-center justify-center rounded-full bg-[#a64e43] text-white shadow-sm"><Plus className="size-4"/></button>}
          </div>
          {customizing === item.id && item.options?.length > 0 && <div className="mt-3 space-y-2 border-t border-[#e5dccf] pt-3">
            <p className="text-[10px] font-semibold tracking-widest text-[#86796b]">PERSONALIZA</p>
            {item.options.map((option) => <label key={option} className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={selectedOptions.includes(option)} onChange={(e) => setSelectedOptions((s) => e.target.checked ? [...s,option] : s.filter((x) => x !== option))} className="accent-[#a64e43]"/>{option}</label>)}
            <button onClick={() => add(item,selectedOptions)} className="w-full rounded-lg bg-[#a64e43] px-3 py-2 text-[11px] font-semibold text-white">Agregar al pedido</button>
          </div>}
        </div>
      </article>)}
      {visibleItems.length === 0 && <div className="col-span-2 rounded-2xl border border-dashed border-[#d9d0c3] bg-[#f5f0e7] p-7 text-center"><Soup className="mx-auto size-8 text-[#a99d8d]"/><p className="mt-2 font-serif text-lg">Próximamente</p><p className="mt-1 text-xs text-[#82786c]">Estamos preparando esta parte del menú.</p></div>}
    </div>

    {cart.length > 0 && <section id="keiken-cart" className="overflow-hidden rounded-[1.6rem] border border-[#d9d0c3] bg-[#f5f0e7] shadow-sm">
      <div className="flex items-center justify-between bg-[#292621] px-5 py-4 text-[#f7f0e5]">
        <div className="flex items-center gap-2"><ShoppingBag className="size-4 text-[#d9a29a]"/><h2 className="font-serif text-xl">Tu pedido</h2></div>
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs">{itemCount} {itemCount === 1 ? "artículo" : "artículos"}</span>
      </div>
      <div className="space-y-1 px-4 py-2">
        {cart.map((line, i) => <div key={line.item.id + line.options.join("-") + i} className="flex items-center gap-2 border-b border-[#e2d9cc] py-3 last:border-0">
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{line.item.name}</p>{line.options.length > 0 && <p className="text-[10px] text-[#81776b]">{line.options.join(", ")}</p>}<p className="mt-1 text-xs text-[#655c51]">{money(line.item.price_cents * line.quantity)}</p></div>
          <button onClick={() => change(line,-1)} aria-label="Quitar uno" className="flex size-8 items-center justify-center rounded-full border border-[#d2c7b8]"><Minus className="size-3"/></button><span className="w-4 text-center text-sm tabular-nums">{line.quantity}</span><button onClick={() => change(line,1)} aria-label="Agregar uno" className="flex size-8 items-center justify-center rounded-full bg-[#292621] text-white"><Plus className="size-3"/></button>
        </div>)}
      </div>
      <div className="space-y-3 border-t border-[#ddd3c5] px-4 py-4">
        <p className="text-[10px] font-semibold tracking-[.2em] text-[#a34d43]">ENTREGA</p>
        <div className="grid grid-cols-2 gap-2">
          {data.settings.pickup_enabled && <button onClick={() => setFulfillment("pickup")} className={`rounded-xl border px-3 py-3 text-xs font-semibold ${fulfillment === "pickup" ? "border-[#292621] bg-[#292621] text-white" : "border-[#d5cabc] bg-white/50 text-[#62594e]"}`}>Recoger en local</button>}
          {data.settings.delivery_enabled && <button onClick={() => setFulfillment("delivery")} className={`rounded-xl border px-3 py-3 text-xs font-semibold ${fulfillment === "delivery" ? "border-[#292621] bg-[#292621] text-white" : "border-[#d5cabc] bg-white/50 text-[#62594e]"}`}>A domicilio</button>}
        </div>
        {fulfillment === "delivery" && <div className="space-y-2">
          <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="w-full rounded-xl border border-[#d5cabc] bg-white/70 p-3 text-xs"><option value="">Selecciona tu zona</option>{data.zones.map((z) => <option key={z.id} value={z.id}>{z.name} · {money(z.fee_cents)}</option>)}</select>
          <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número, colonia y referencias" rows={2} className="w-full rounded-xl border border-[#d5cabc] bg-white/70 p-3 text-xs"/>
        </div>}
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notas para tu pedido (opcional)" rows={2} className="w-full rounded-xl border border-[#d5cabc] bg-white/70 p-3 text-xs"/>
        <div className="space-y-2 border-t border-[#ddd3c5] pt-3 text-xs"><div className="flex justify-between"><span className="text-[#776d61]">Subtotal</span><span>{money(subtotal)}</span></div>{fulfillment === "delivery" && <div className="flex justify-between"><span className="text-[#776d61]">Envío</span><span>{money(zone?.fee_cents ?? 0)}</span></div>}<div className="flex justify-between pt-1 text-base font-bold"><span>Total</span><span>{money(total)}</span></div></div>
        {subtotal < data.settings.minimum_order_cents && <p className="text-[10px] text-[#a34d43]">Pedido mínimo: {money(data.settings.minimum_order_cents)}</p>}
        <button disabled={busy || subtotal < data.settings.minimum_order_cents || (fulfillment === "delivery" && (!zoneId || address.trim().length < 5))} onClick={checkout} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#a64e43] px-4 py-3.5 text-sm font-bold text-white shadow-sm disabled:opacity-45">{busy ? "Guardando pedido…" : "Confirmar por WhatsApp"}<ArrowUpRight className="size-4"/></button>
        <p className="text-center text-[10px] leading-relaxed text-[#8b8073]">Primero registramos tu pedido en Caja; después abrimos WhatsApp para confirmar.</p>
      </div>
    </section>}
    {cart.length > 0 && <div className="sticky bottom-3 z-20"><button onClick={() => document.querySelector("#keiken-cart")?.scrollIntoView({behavior:"smooth"})} className="flex w-full items-center justify-between rounded-full bg-[#292621] px-5 py-3.5 text-sm font-semibold text-white shadow-xl" aria-label="Ver pedido"><span className="flex items-center gap-2"><ShoppingBag className="size-4"/>Ver mi pedido · {itemCount}</span><span>{money(total)}</span></button></div>}
  </div>;
}
