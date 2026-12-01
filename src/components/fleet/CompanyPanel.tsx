"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Bike, Bot, Copy, LayoutDashboard, MapPin, MessageCircle, Package, Phone, Plus, Store, Trash2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { waLink as localisWa } from "@/lib/site";
import { STATUS_LABEL, waLink, type Delivery, type DeliveryStatus, type Driver } from "@/lib/fleet/model";

const FleetMap = dynamic(() => import("./FleetMap"), { ssr: false, loading: () => <div className="h-[380px] animate-pulse rounded-2xl bg-white/5" /> });

type D = Driver & { live: boolean; link: string | null };
type P = Delivery & { track: string | null };
interface State {
  ok: boolean;
  error?: string;
  drivers: D[];
  deliveries: P[];
}
export interface PanelBusiness {
  id: string;
  name: string;
  sector: string;
  area: string;
  about: string;
  hours: string | null;
  phone: string | null;
  whatsapp: string;
  services: { name: string; price?: string }[];
  faqs: number;
  stellaActive: boolean;
}
export interface PanelStats {
  messages: number;
  contacts: number;
  costUsd: number;
}
export interface PanelContact {
  id: string;
  name: string;
  phone: string;
  email: string;
  date: string;
  details: string | null;
}

const TONE: Record<DeliveryStatus, string> = {
  pendiente: "bg-amber-500/15 text-amber-100",
  asignado: "bg-sky-500/15 text-sky-100",
  en_camino: "bg-cyan-400/20 text-cyan-100",
  entregado: "bg-emerald-500/15 text-emerald-100",
  cancelado: "bg-white/10 text-muted",
};
const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "—");
const ago = (iso: string | null) => {
  if (!iso) return "sin señal";
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? `hace ${s} s` : s < 3600 ? `hace ${Math.round(s / 60)} min` : `a las ${hhmm(iso)}`;
};

export default function CompanyPanel({ token, business, color, initial, stats, contacts, modules }: { token: string; business: PanelBusiness; color: string; initial: State; stats: PanelStats; contacts: PanelContact[]; modules: string[] }) {
  const tabs = useMemo(
    () =>
      [
        { id: "resumen", label: "Resumen", icon: LayoutDashboard },
        modules.includes("reparto") && { id: "reparto", label: "Reparto en directo", icon: Bike },
        modules.includes("stella") && { id: "stella", label: "Stella", icon: Bot },
        { id: "negocio", label: "Mi negocio", icon: Store },
      ].filter(Boolean) as { id: string; label: string; icon: typeof Bike }[],
    [modules]
  );
  const [tab, setTab] = useState("resumen");
  const [s, setS] = useState<State>(initial);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`/api/panel?t=${encodeURIComponent(token)}`, { cache: "no-store" });
      const j = (await r.json()) as State;
      if (j.ok || j.error) setS((prev) => (j.ok ? j : { ...prev, ok: false, error: j.error }));
    } catch {}
  }, [token]);

  // Actualización en directo (más rápida si hay repartos en curso).
  const moving = s.deliveries.some((d) => d.status === "en_camino") || s.drivers.some((d) => d.live);
  useEffect(() => {
    const id = window.setInterval(() => !document.hidden && refresh(), moving ? 6000 : 15000);
    return () => window.clearInterval(id);
  }, [refresh, moving]);

  async function act(payload: Record<string, unknown>, okText?: string): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/panel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, ...payload }) });
      const j = (await r.json()) as State;
      if (!r.ok || !j.ok) {
        setMsg({ tone: "err", text: j.error ?? "No se pudo completar." });
        return false;
      }
      setS(j);
      if (okText) setMsg({ tone: "ok", text: okText });
      return true;
    } catch {
      setMsg({ tone: "err", text: "Sin conexión. Inténtalo de nuevo." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const today = new Date().toDateString();
  const todays = s.deliveries.filter((d) => new Date(d.created_at).toDateString() === today);
  const count = (st: DeliveryStatus) => s.deliveries.filter((d) => d.status === st).length;
  const liveDrivers = s.drivers.filter((d) => d.live).length;

  return (
    <div className="min-h-dvh bg-background text-foreground" style={{ ["--brand" as string]: color }}>
      <header className="sticky top-0 z-[500] border-b border-white/10 bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl font-display text-lg font-black text-[#0b0f17]" style={{ background: color }} aria-hidden="true">
            {business.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold leading-tight">{business.name}</h1>
            <p className="text-xs text-muted">Panel de tu empresa · LOCALIS AI</p>
          </div>
          <nav className="ml-auto flex gap-1 overflow-x-auto" aria-label="Secciones del panel">
            {tabs.map((t) => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined} className={cn("inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold", tab === t.id ? "bg-white/10 text-foreground" : "text-muted hover:bg-white/5")}>
                <t.icon size={15} aria-hidden="true" /> {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {!s.ok && s.error && (
          <p role="alert" className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            {s.error}
          </p>
        )}
        {msg && (
          <p role="status" className={cn("rounded-xl border px-4 py-2.5 text-sm", msg.tone === "ok" ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-100" : "border-red-400/40 bg-red-500/10 text-red-100")}>
            {msg.text}
          </p>
        )}

        {tab === "resumen" && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi icon={Package} label="Pedidos de hoy" value={todays.length} hint={`${count("pendiente") + count("asignado")} por salir`} />
              <Kpi icon={Bike} label="En camino" value={count("en_camino")} hint={`${liveDrivers} repartidor(es) en directo`} color={color} />
              <Kpi icon={Bot} label="Mensajes de Stella (mes)" value={stats.messages} hint={business.stellaActive ? "Stella activa" : "Stella sin activar"} />
              <Kpi icon={Users} label="Contactos de Stella (mes)" value={stats.contacts} hint="Personas que dejaron sus datos" />
            </div>
            {modules.includes("reparto") && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-bold">Tu flota ahora</h2>
                  <button type="button" onClick={() => setTab("reparto")} className="text-sm underline" style={{ color }}>
                    Gestionar reparto →
                  </button>
                </div>
                <FleetMap color={color} drivers={s.drivers.filter((d) => d.last_lat != null && d.last_lng != null).map((d) => ({ id: d.id, name: d.name, lat: d.last_lat!, lng: d.last_lng!, live: d.live }))} dests={s.deliveries.filter((d) => (d.status === "en_camino" || d.status === "asignado") && d.dest_lat != null).map((d) => ({ id: d.id, label: `${d.customer_name} · ${d.address}`, lat: d.dest_lat!, lng: d.dest_lng! }))} />
              </section>
            )}
          </>
        )}

        {tab === "reparto" && <Reparto s={s} act={act} busy={busy} color={color} business={business} />}

        {tab === "stella" && (
          <section className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Kpi icon={Bot} label="Estado" value={business.stellaActive ? "Activa" : "Preparándose"} hint={business.stellaActive ? "Atiende en tu web" : "LOCALIS la está configurando"} />
              <Kpi icon={MessageCircle} label="Mensajes este mes" value={stats.messages} hint="Respuestas de Stella a tus clientes" />
              <Kpi icon={Users} label="Contactos este mes" value={stats.contacts} hint="Con su consentimiento" />
            </div>
            <div className="rounded-2xl border border-white/10 p-4">
              <h2 className="font-display text-lg font-bold">Últimos contactos que ha recogido Stella</h2>
              {contacts.length === 0 ? (
                <p className="mt-2 text-sm text-muted">Todavía no hay contactos.</p>
              ) : (
                <ul className="mt-3 divide-y divide-white/10">
                  {contacts.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                      <span className="font-semibold">{c.name}</span>
                      <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="underline" style={{ color }}>
                        {c.phone}
                      </a>
                      {c.email && <span className="text-muted">{c.email}</span>}
                      <span className="ml-auto text-xs text-muted">{new Date(c.date).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                      {c.details && <p className="w-full text-xs text-muted">{c.details}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {tab === "negocio" && (
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-white/10 p-4 text-sm">
              <h2 className="font-display text-lg font-bold">Lo que sabe Stella de tu negocio</h2>
              <p>
                <span className="text-muted">Sector:</span> {business.sector || "—"} · <span className="text-muted">Zona:</span> {business.area || "—"}
              </p>
              <p className="text-muted">{business.about || "Sin descripción todavía."}</p>
              <p>
                <span className="text-muted">Horario:</span> {business.hours || "—"}
              </p>
              <p>
                <span className="text-muted">Teléfono:</span> {business.phone || "—"} · <span className="text-muted">WhatsApp:</span> {business.whatsapp || "—"}
              </p>
              <p className="text-muted">{business.faqs} pregunta(s) frecuente(s) configurada(s).</p>
            </div>
            <div className="rounded-2xl border border-white/10 p-4 text-sm">
              <h2 className="font-display text-lg font-bold">Servicios y precios</h2>
              {business.services.length ? (
                <ul className="mt-2 space-y-1.5">
                  {business.services.map((x, i) => (
                    <li key={i} className="flex justify-between gap-3">
                      <span>{x.name}</span>
                      <span className="text-muted">{x.price ?? ""}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-muted">Sin servicios todavía.</p>
              )}
              <p className="mt-4 text-xs text-muted">¿Algo ha cambiado? Escríbenos y lo actualizamos para que Stella responda con la información correcta.</p>
              <a href={localisWa(`Hola, soy de ${business.name}. Quiero actualizar la información de mi negocio:`)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost mt-2 min-h-[44px]">
                Pedir un cambio por WhatsApp
              </a>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, hint, color }: { icon: typeof Bike; label: string; value: number | string; hint?: string; color?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="flex items-center gap-2 text-xs text-muted">
        <Icon size={14} aria-hidden="true" /> {label}
      </p>
      <p className="mt-1 font-display text-3xl font-bold" style={color ? { color } : undefined}>
        {value}
      </p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

function Reparto({ s, act, busy, color, business }: { s: State; act: (p: Record<string, unknown>, ok?: string) => Promise<boolean>; busy: boolean; color: string; business: PanelBusiness }) {
  const [form, setForm] = useState({ customer_name: "", customer_phone: "", address: "", notes: "", driver_id: "" });
  const [drv, setDrv] = useState({ name: "", phone: "" });
  const [filter, setFilter] = useState<"abiertos" | "todos">("abiertos");
  const [copied, setCopied] = useState("");
  const open = s.deliveries.filter((d) => filter === "todos" || d.status === "pendiente" || d.status === "asignado" || d.status === "en_camino");
  const driverName = (id: string | null) => s.drivers.find((d) => d.id === id)?.name ?? "";

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {}
  }
  async function newDelivery(e: FormEvent) {
    e.preventDefault();
    if (await act({ action: "pedido", ...form }, "Pedido creado.")) setForm({ customer_name: "", customer_phone: "", address: "", notes: "", driver_id: form.driver_id });
  }
  async function newDriver(e: FormEvent) {
    e.preventDefault();
    if (await act({ action: "repartidor", ...drv }, "Repartidor añadido. Envíale su enlace por WhatsApp.")) setDrv({ name: "", phone: "" });
  }
  const input = "min-h-[44px] w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 text-base";

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
      <div className="space-y-4">
        {s.drivers.length === 0 && (
          <ol className="grid gap-3 rounded-2xl border p-4 text-base sm:grid-cols-3" style={{ borderColor: color }} aria-label="Cómo empezar">
            {[
              ["Añade a tus repartidores", "A la derecha: nombre y móvil."],
              ["Envíales su enlace", "Con el botón de WhatsApp. Lo abren en el móvil y pulsan «Empezar»."],
              ["Crea los pedidos", "Asígnalos y pulsa «Enviar al cliente» para que vea su pedido en el mapa."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold text-[#0b0f17]" style={{ background: color }}>{i + 1}</span>
                <span>
                  <strong className="block">{t}</strong>
                  <span className="text-sm text-muted">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
        <FleetMap
          color={color}
          height={420}
          drivers={s.drivers.filter((d) => d.last_lat != null && d.last_lng != null).map((d) => ({ id: d.id, name: d.name, lat: d.last_lat!, lng: d.last_lng!, live: d.live }))}
          dests={s.deliveries.filter((d) => (d.status === "en_camino" || d.status === "asignado") && d.dest_lat != null).map((d) => ({ id: d.id, label: `${d.customer_name} · ${d.address}`, lat: d.dest_lat!, lng: d.dest_lng! }))}
        />
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">Pedidos</h2>
          <div className="flex rounded-xl border border-white/10 p-0.5 text-xs">
            {(["abiertos", "todos"] as const).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={cn("min-h-[36px] rounded-lg px-3 font-semibold", filter === f ? "bg-white/10" : "text-muted")}>
                {f === "abiertos" ? "En curso" : "Últimas 36 h"}
              </button>
            ))}
          </div>
        </div>
        {open.length === 0 && <p className="rounded-xl border border-white/10 p-4 text-sm text-muted">No hay pedidos {filter === "abiertos" ? "en curso" : "recientes"}. Crea uno con el formulario.</p>}
        <ul className="space-y-2.5">
          {open.map((d) => (
            <li key={d.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5" data-testid="pedido">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", TONE[d.status])}>{STATUS_LABEL[d.status]}</span>
                <span className="font-semibold">{d.customer_name}</span>
                {d.customer_phone && (
                  <a href={`tel:${d.customer_phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
                    <Phone size={13} aria-hidden="true" /> {d.customer_phone}
                  </a>
                )}
                <span className="ml-auto text-xs text-muted">{hhmm(d.created_at)}</span>
              </div>
              <p className="mt-1 flex items-start gap-1.5 text-sm">
                <MapPin size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" /> {d.address}
                {d.dest_lat == null && <span className="text-xs text-amber-200/80">(sin punto en el mapa)</span>}
              </p>
              {d.notes && <p className="mt-0.5 text-xs text-muted">{d.notes}</p>}
              {d.status !== "entregado" && d.status !== "cancelado" && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <select aria-label="Repartidor" disabled={busy} value={d.driver_id ?? ""} onChange={(e) => act({ action: "asignar", id: d.id, driver_id: e.target.value || null })} className="min-h-[40px] rounded-lg border border-white/10 bg-white/[0.04] px-2 text-sm">
                    <option value="">Sin repartidor</option>
                    {s.drivers.filter((x) => x.active).map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                        {x.live ? " · en directo" : ""}
                      </option>
                    ))}
                  </select>
                  {d.status !== "en_camino" && (
                    <button type="button" disabled={busy} onClick={() => act({ action: "estado", id: d.id, status: "en_camino" })} className="min-h-[40px] rounded-lg border border-white/10 px-3 text-sm hover:bg-white/5">
                      Ha salido
                    </button>
                  )}
                  {d.status === "en_camino" && (
                    <button type="button" disabled={busy} onClick={() => act({ action: "estado", id: d.id, status: "entregado" }, "Pedido entregado.")} className="min-h-[40px] rounded-lg bg-emerald-500/20 px-3 text-sm font-semibold text-emerald-100">
                      Entregado
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => confirm("¿Cancelar este pedido?") && act({ action: "estado", id: d.id, status: "cancelado" })} className="min-h-[40px] rounded-lg px-3 text-sm text-red-200 hover:bg-red-500/10">
                    Cancelar
                  </button>
                  {d.track && (
                    <span className="ml-auto flex gap-1.5">
                      <button type="button" onClick={() => copy(d.track!, d.id)} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-white/10 px-3 text-xs" title="Copiar enlace de seguimiento">
                        <Copy size={13} aria-hidden="true" /> {copied === d.id ? "¡Copiado!" : "Seguimiento"}
                      </button>
                      {d.customer_phone && (
                        <a href={waLink(d.customer_phone, `Hola ${d.customer_name.split(" ")[0]}, puedes seguir tu pedido de ${business.name} en directo aquí: ${d.track}`)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 text-xs font-semibold text-[#0b0f17]" style={{ background: color }}>
                          <MessageCircle size={13} aria-hidden="true" /> Enviar al cliente
                        </a>
                      )}
                    </span>
                  )}
                </div>
              )}
              {(d.status === "entregado" || d.status === "cancelado") && (
                <p className="mt-1 text-xs text-muted">
                  {d.status === "entregado" ? `Entregado a las ${hhmm(d.delivered_at)}` : "Cancelado"}
                  {d.driver_id ? ` · ${driverName(d.driver_id)}` : ""}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>

      <aside className="space-y-4">
        <form onSubmit={newDelivery} className="space-y-2.5 rounded-2xl border border-white/10 p-4" aria-labelledby="np-h">
          <h3 id="np-h" className="flex items-center gap-2 font-display text-lg font-bold">
            <Plus size={18} aria-hidden="true" /> Nuevo pedido
          </h3>
          <input required aria-label="Nombre del cliente" placeholder="Nombre del cliente" className={input} maxLength={120} value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
          <input aria-label="Teléfono del cliente" placeholder="Teléfono (para enviarle el seguimiento)" type="tel" className={input} maxLength={40} value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} />
          <input required aria-label="Dirección de entrega" placeholder="Dirección de entrega" className={input} maxLength={240} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <input aria-label="Notas" placeholder="Notas (piso, timbre, pedido…)" className={input} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <select aria-label="Repartidor" className={input} value={form.driver_id} onChange={(e) => setForm({ ...form, driver_id: e.target.value })}>
            <option value="">Asignar después</option>
            {s.drivers.filter((x) => x.active).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy} className="btn btn-primary min-h-[46px] w-full disabled:opacity-50">
            Crear pedido
          </button>
        </form>

        <section className="space-y-3 rounded-2xl border border-white/10 p-4" aria-labelledby="rp-h">
          <h3 id="rp-h" className="flex items-center gap-2 font-display text-lg font-bold">
            <Bike size={18} aria-hidden="true" /> Tus repartidores
          </h3>
          <p className="text-xs text-muted">Cada repartidor abre su enlace en el móvil, pulsa «Empezar» y verás su posición en el mapa. Sin apps que instalar y sin comisiones por pedido.</p>
          <ul className="space-y-2">
            {s.drivers.map((d) => (
              <li key={d.id} className={cn("rounded-xl border border-white/10 p-2.5 text-sm", !d.active && "opacity-60")}>
                <div className="flex items-center gap-2">
                  <span className={cn("h-2.5 w-2.5 rounded-full", d.live ? "bg-emerald-400" : "bg-white/25")} aria-hidden="true" />
                  <span className="font-semibold">{d.name}</span>
                  <span className="text-xs text-muted">{d.live ? "en directo" : ago(d.last_at)}</span>
                  <button type="button" disabled={busy} onClick={() => confirm(`¿Quitar a ${d.name}? Su enlace dejará de funcionar.`) && act({ action: "repartidor-borrar", id: d.id })} className="ml-auto rounded-lg p-1.5 text-muted hover:text-red-300" aria-label={`Quitar a ${d.name}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
                {d.link && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => copy(d.link!, `d${d.id}`)} className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs">
                      <Copy size={12} aria-hidden="true" /> {copied === `d${d.id}` ? "¡Copiado!" : "Copiar su enlace"}
                    </button>
                    {d.phone && (
                      <a href={waLink(d.phone, `Hola ${d.name.split(" ")[0]}, este es tu enlace de repartidor de ${business.name}. Ábrelo en el móvil y pulsa «Empezar»: ${d.link}`)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs">
                        <MessageCircle size={12} aria-hidden="true" /> Enviárselo por WhatsApp
                      </a>
                    )}
                    <button type="button" disabled={busy} onClick={() => act({ action: "repartidor-activo", id: d.id, active: !d.active })} className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs text-muted hover:text-foreground">
                      {d.active ? "Pausar" : "Reactivar"}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <form onSubmit={newDriver} className="space-y-2 border-t border-white/10 pt-3">
            <input required aria-label="Nombre del repartidor" placeholder="Nombre del repartidor" className={input} maxLength={80} value={drv.name} onChange={(e) => setDrv({ ...drv, name: e.target.value })} />
            <input aria-label="Móvil del repartidor" placeholder="Móvil (para enviarle su enlace)" type="tel" className={input} maxLength={40} value={drv.phone} onChange={(e) => setDrv({ ...drv, phone: e.target.value })} />
            <button type="submit" disabled={busy} className="btn btn-ghost min-h-[44px] w-full disabled:opacity-50">
              Añadir repartidor
            </button>
          </form>
        </section>
      </aside>
    </div>
  );
}
