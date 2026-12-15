import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../../shared/api";
import { PrivateImage } from "../../../shared/PrivateImage";
import { toast } from "./Toast";

const money = (n: number) => "$" + (n / 100).toFixed(2);
async function api(path: string, method = "GET", body?: unknown) {
  const res = await apiFetch(path, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "No se pudo completar");
  return data;
}
async function upload(file: File) {
  const res = await apiFetch("/app-api/files", { method: "POST", headers: { "Content-Type": file.type, "X-File-Name": encodeURIComponent(file.name) }, body: file });
  const data = await res.json(); if (!res.ok) throw new Error(data.error || "No se pudo subir la foto"); return data.key as string;
}

export function OrdersAdmin() {
  const qc = useQueryClient();
  const { data: orders = [], isLoading } = useQuery<any[]>({ queryKey: ["orders"], queryFn: () => api("/app-api/orders") });
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState("");
  const statuses = [["new","Nuevo"],["confirmed","Confirmado"],["preparing","Preparando"],["ready","Listo"],["completed","Completado"],["cancelled","Cancelado"]];
  async function status(id: string, value: string) {
    setBusy(id); try { await api("/app-api/orders/" + id + "/status", "PUT", { status: value }); await qc.invalidateQueries({ queryKey: ["orders"] }); toast.success("Pedido actualizado"); } catch (e: any) { toast.error(e.message); } finally { setBusy(""); }
  }
  const visible = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  return <div className="space-y-4">
    <div className="flex items-center justify-between"><h2 className="font-serif text-lg">Pedidos</h2><span className="text-sm text-secondary">{orders.length} recientes</span></div>
    <select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-full rounded-xl border border-border bg-surface p-3 text-sm"><option value="all">Todos los pedidos</option>{statuses.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
    {isLoading && <p className="text-sm text-secondary">Cargando pedidos…</p>}
    {visible.map((o) => <article key={o.id} className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3"><div><h3 className="font-serif text-lg">Pedido #{o.order_number}</h3><p className="text-xs text-secondary">{new Date(o.created_at).toLocaleString("es-MX")} · {o.customer_name} · {o.customer_phone}</p></div><strong>{money(o.total_cents)}</strong></div>
      <p className="mt-2 text-sm font-medium">{o.fulfillment_type === "pickup" ? "Recoger en local" : "Envío · " + (o.delivery_zone_name ?? "")}</p>
      {o.delivery_address && <p className="text-sm text-secondary">{o.delivery_address}</p>}{o.delivery_notes && <p className="text-xs text-secondary">Nota: {o.delivery_notes}</p>}
      <ul className="mt-3 space-y-1 border-t border-border pt-3 text-sm">{o.items.map((line: any, i: number) => <li key={i}>{line.quantity} × {line.item_name}{line.selected_options?.length ? " · " + line.selected_options.join(", ") : ""} — {money(line.line_total_cents)}</li>)}</ul>
      <div className="mt-3 flex flex-wrap gap-2"><select disabled={busy === o.id} value={o.status} onChange={(e) => status(o.id, e.target.value)} className="min-w-0 flex-1 rounded-xl border border-border bg-background p-2 text-sm">{statuses.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
        <a href={"https://wa.me/" + String(o.customer_phone).replace(/\D/g,"") + "?text=" + encodeURIComponent("Hola " + o.customer_name + ", sobre tu pedido KEIKEN #" + o.order_number)} target="_blank" rel="noreferrer" className="rounded-xl border border-border px-3 py-2 text-sm">WhatsApp</a></div>
    </article>)}
    {!isLoading && visible.length === 0 && <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-secondary">Todavía no hay pedidos en esta lista.</p>}
  </div>;
}

export function MenuAdmin() {
  const qc = useQueryClient();
  const { data: categories = [] } = useQuery<any[]>({ queryKey: ["menu-categories-admin"], queryFn: () => api("/app-api/menu/categories") });
  const { data: items = [] } = useQuery<any[]>({ queryKey: ["menu-items-admin"], queryFn: () => api("/app-api/menu/items") });
  const { data: config } = useQuery<any>({ queryKey: ["order-settings"], queryFn: () => api("/app-api/order-settings") });
  const [name, setName] = useState(""), [description, setDescription] = useState(""), [price, setPrice] = useState(""), [category, setCategory] = useState(""), [options, setOptions] = useState(""), [imageKey, setImageKey] = useState<string | null>(null), [editing, setEditing] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState(""), [zoneName, setZoneName] = useState(""), [zoneFee, setZoneFee] = useState(""), [whatsapp, setWhatsapp] = useState<string | null>(null), [minimum, setMinimum] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [pickup, setPickup] = useState(true), [delivery, setDelivery] = useState(true);
  async function refresh() { await Promise.all([qc.invalidateQueries({ queryKey: ["menu-categories-admin"] }), qc.invalidateQueries({ queryKey: ["menu-items-admin"] }), qc.invalidateQueries({ queryKey: ["order-settings"] }), qc.invalidateQueries({ queryKey: ["order-menu"] })]); }
  async function saveItem() {
    const cents = Math.round(Number(price) * 100);
    if (!name.trim() || !Number.isInteger(cents) || cents < 0) return toast.error("Revisa nombre y precio.");
    setBusy(true);
    try { await api("/app-api/menu/items", editing ? "PUT" : "POST", { id: editing, name, description, priceCents: cents, categoryId: category || null, options: options.split(",").map(x => x.trim()).filter(Boolean), imageKey }); await refresh(); setEditing(null); setName(""); setDescription(""); setPrice(""); setOptions(""); setImageKey(null); toast.success("Producto guardado"); }
    catch(e:any){toast.error(e.message)} finally{setBusy(false)}
  }
  async function editItem(item:any) { setEditing(item.id); setName(item.name); setDescription(item.description ?? ""); setPrice((item.price_cents/100).toFixed(2)); setCategory(item.category_id ?? ""); setOptions((item.options ?? []).join(", ")); setImageKey(item.image_key ?? null); }
  async function toggleItem(item:any) { try { await api("/app-api/menu/items","PUT",{id:item.id,name:item.name,description:item.description,priceCents:item.price_cents,categoryId:item.category_id,options:item.options,imageKey:item.image_key,available:!item.available}); await refresh(); } catch(e:any){toast.error(e.message)} }
  async function addCategory() { if(!newCategory.trim()) return; try { await api("/app-api/menu/categories","POST",{name:newCategory}); setNewCategory(""); await refresh(); } catch(e:any){toast.error(e.message)} }
  async function addZone() { const fee=Math.round(Number(zoneFee)*100); if(!zoneName.trim()||!Number.isInteger(fee)||fee<0)return toast.error("Revisa zona y tarifa."); try { await api("/app-api/delivery-zones","POST",{name:zoneName,feeCents:fee}); setZoneName("");setZoneFee("");await refresh(); } catch(e:any){toast.error(e.message)} }
  async function saveSettings() { try { await api("/app-api/order-settings","PUT",{whatsappPhone:whatsapp ?? config?.settings?.whatsapp_phone ?? "",minimumOrderCents:Math.round(Number(minimum ?? (config?.settings?.minimum_order_cents ?? 0)/100)*100),pickupEnabled:pickup,deliveryEnabled:delivery});await refresh();toast.success("Configuración guardada"); } catch(e:any){toast.error(e.message)} }
  return <div className="space-y-5">
    <section className="rounded-2xl border border-border bg-surface p-4 space-y-3"><h2 className="font-serif text-lg">Categorías</h2><div className="flex gap-2"><input value={newCategory} onChange={e=>setNewCategory(e.target.value)} placeholder="Nueva categoría" className="min-w-0 flex-1 rounded-xl border border-border bg-background p-2 text-sm"/><button onClick={addCategory} className="rounded-xl bg-accent px-3 text-sm text-white">Agregar</button></div><div className="flex flex-wrap gap-2">{categories.map(c=><span key={c.id} className="rounded-full bg-inset px-3 py-1 text-xs">{c.name}</span>)}</div></section>
    <section className="rounded-2xl border border-border bg-surface p-4 space-y-3"><h2 className="font-serif text-lg">{editing ? "Editar producto" : "Nuevo producto"}</h2>
      <input value={name} onChange={e=>setName(e.target.value)} placeholder="Nombre del producto" className="w-full rounded-xl border border-border bg-background p-3 text-sm"/>
      <textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Descripción" className="w-full rounded-xl border border-border bg-background p-3 text-sm"/>
      <div className="grid grid-cols-2 gap-2"><input value={price} onChange={e=>setPrice(e.target.value)} placeholder="Precio (ej. 140)" type="number" step="0.01" className="rounded-xl border border-border bg-background p-3 text-sm"/><select value={category} onChange={e=>setCategory(e.target.value)} className="rounded-xl border border-border bg-background p-3 text-sm"><option value="">Sin categoría</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <input value={options} onChange={e=>setOptions(e.target.value)} placeholder="Opciones separadas por coma (ej. Sin cebolla, Extra picante)" className="w-full rounded-xl border border-border bg-background p-3 text-sm"/>
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{const file=e.target.files?.[0];if(file){try{setImageKey(await upload(file));}catch(err:any){toast.error(err.message)}}e.target.value=""}} className="w-full text-xs"/>
      {imageKey && <p className="text-xs text-secondary">Imagen seleccionada: {imageKey}</p>}
      <div className="flex gap-2"><button disabled={busy} onClick={saveItem} className="flex-1 rounded-xl bg-accent p-3 text-sm font-semibold text-white">{busy ? "Guardando…" : editing ? "Guardar cambios" : "Agregar producto"}</button>{editing && <button onClick={()=>{setEditing(null);setName("");setDescription("");setPrice("");setOptions("");setImageKey(null)}} className="rounded-xl border border-border px-3 text-sm">Cancelar</button>}</div>
    </section>
    <section className="space-y-2"><h2 className="font-serif text-lg">Menú publicado</h2>{items.map(item=><article key={item.id} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3">{item.image_key && <PrivateImage imageKey={item.image_key} alt="" className="size-14 rounded-lg object-cover"/>}<div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{item.name}</p><p className="text-xs text-secondary">{money(item.price_cents)} · {item.available?"Disponible":"Oculto"}</p></div><button onClick={()=>toggleItem(item)} className="rounded-lg border border-border px-2 py-1 text-xs">{item.available?"Ocultar":"Mostrar"}</button><button onClick={()=>editItem(item)} className="rounded-lg border border-border px-2 py-1 text-xs">Editar</button></article>)}</section>
    <section className="rounded-2xl border border-border bg-surface p-4 space-y-3"><h2 className="font-serif text-lg">Entrega y WhatsApp</h2><input value={whatsapp ?? config?.settings?.whatsapp_phone ?? ""} onChange={e=>setWhatsapp(e.target.value)} placeholder="WhatsApp con lada: 52 + 10 dígitos" className="w-full rounded-xl border border-border bg-background p-3 text-sm"/><input value={minimum ?? String((config?.settings?.minimum_order_cents ?? 0)/100)} onChange={e=>setMinimum(e.target.value)} type="number" placeholder="Pedido mínimo" className="w-full rounded-xl border border-border bg-background p-3 text-sm"/>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pickup} onChange={e=>setPickup(e.target.checked)}/> Aceptar recoger en local</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={delivery} onChange={e=>setDelivery(e.target.checked)}/> Aceptar envío a domicilio</label><div className="flex gap-2"><input value={zoneName} onChange={e=>setZoneName(e.target.value)} placeholder="Zona de envío" className="min-w-0 flex-1 rounded-xl border border-border bg-background p-2 text-sm"/><input value={zoneFee} onChange={e=>setZoneFee(e.target.value)} placeholder="$ envío" type="number" className="w-24 rounded-xl border border-border bg-background p-2 text-sm"/><button onClick={addZone} className="rounded-xl bg-accent px-3 text-sm text-white">+</button></div>{(config?.zones ?? []).map((z:any)=><p key={z.id} className="text-xs text-secondary">{z.name} · {money(z.fee_cents)}</p>)}<button onClick={saveSettings} className="w-full rounded-xl bg-accent p-3 text-sm font-semibold text-white">Guardar configuración</button></section>
  </div>;
}
