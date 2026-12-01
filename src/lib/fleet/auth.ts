import "server-only";
// Comprobación de los enlaces firmados contra la base de datos (empresa existente, versión del enlace,
// repartidor activo, pedido de esa empresa) y estado que ven el panel, el repartidor y el cliente.
import { fetchBusiness } from "@/lib/stella/store";
import type { StellaBusiness } from "@/lib/stella/ficha";
import { accessSecret, verifyAccess } from "./access";
import { distanceM, etaMinutes, isLive, isUuid, type Delivery, type Driver } from "./model";
import { driverUrl, getDelivery, getDriver, getPanel, listDeliveries, listDriverDeliveries, listDrivers, trackUrl, type PanelRow } from "./store";

export function originOf(req: { headers: Headers }): string {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export async function panelFromToken(token: unknown): Promise<{ business: StellaBusiness; panel: PanelRow } | null> {
  const secret = accessSecret();
  const p = secret ? await verifyAccess(secret, token, "panel") : null;
  if (!p) return null;
  const business = await fetchBusiness(p.b);
  if (!business || business.builtin) return null;
  const { panel } = await getPanel(p.b);
  if ((p.v ?? 1) !== panel.link_version) return null; // enlace antiguo anulado
  return { business, panel };
}

export async function driverFromToken(token: unknown): Promise<{ business: StellaBusiness; driver: Driver } | null> {
  const secret = accessSecret();
  const p = secret ? await verifyAccess(secret, token, "driver") : null;
  if (!p || !isUuid(p.d)) return null;
  const [business, driver] = await Promise.all([fetchBusiness(p.b), getDriver(p.b, p.d)]);
  if (!business || !driver || !driver.active) return null;
  return { business, driver };
}

export async function trackFromToken(token: unknown): Promise<{ business: StellaBusiness; delivery: Delivery } | null> {
  const secret = accessSecret();
  const p = secret ? await verifyAccess(secret, token, "track") : null;
  if (!p || !isUuid(p.d)) return null;
  const [business, delivery] = await Promise.all([fetchBusiness(p.b), getDelivery(p.b, p.d)]);
  if (!business || !delivery) return null;
  return { business, delivery };
}

export interface PanelState {
  ok: boolean;
  error?: string;
  drivers: (Driver & { live: boolean; link: string | null })[];
  deliveries: (Delivery & { track: string | null })[];
  now: string;
}

export async function panelState(businessId: string, origin: string): Promise<PanelState> {
  const [dr, de] = await Promise.all([listDrivers(businessId), listDeliveries(businessId)]);
  if (!dr.ok || !de.ok) {
    const msg = (!dr.ok ? dr.message : !de.ok ? de.message : "") ?? "";
    return { ok: false, error: /PGRST205|42P01|does not exist|schema cache/i.test(msg) ? "Falta preparar la base de datos del reparto (supabase/reparto.sql)." : "No se pudieron leer los datos del reparto.", drivers: [], deliveries: [], now: new Date().toISOString() };
  }
  const now = Date.now();
  return {
    ok: true,
    drivers: await Promise.all(dr.data.map(async (d) => ({ ...d, live: isLive(d, now), link: await driverUrl(origin, businessId, d.id) }))),
    deliveries: await Promise.all(de.data.map(async (d) => ({ ...d, track: await trackUrl(origin, businessId, d.id) }))),
    now: new Date(now).toISOString(),
  };
}

export async function driverState(businessId: string, driver: Driver) {
  const r = await listDriverDeliveries(businessId, driver.id);
  return { ok: r.ok, deliveries: r.ok ? r.data : [], driver: { id: driver.id, name: driver.name, sharing: driver.sharing, last_at: driver.last_at } };
}

/** Lo que ve el cliente final: solo su pedido, y la posición del repartidor únicamente mientras va hacia él. */
export async function trackState(business: StellaBusiness, d: Delivery) {
  let driver: { lat: number; lng: number; live: boolean; name: string } | null = null;
  let eta: { minutes: number; meters: number } | null = null;
  if (d.status === "en_camino" && d.driver_id) {
    const dr = await getDriver(business.id, d.driver_id);
    if (dr && dr.last_lat != null && dr.last_lng != null && isLive(dr)) {
      driver = { lat: dr.last_lat, lng: dr.last_lng, live: true, name: dr.name.split(" ")[0] };
      if (d.dest_lat != null && d.dest_lng != null) {
        const m = distanceM({ lat: dr.last_lat, lng: dr.last_lng }, { lat: d.dest_lat, lng: d.dest_lng });
        eta = { meters: Math.round(m), minutes: etaMinutes(m) };
      }
    }
  }
  return {
    ok: true,
    business: { name: business.name, phone: business.phone ?? null, whatsapp: business.whatsapp || null },
    delivery: { status: d.status, created_at: d.created_at, picked_at: d.picked_at, delivered_at: d.delivered_at, address: d.address, customer: d.customer_name.split(" ")[0], dest: d.dest_lat != null && d.dest_lng != null ? { lat: d.dest_lat, lng: d.dest_lng } : null },
    driver,
    eta,
  };
}
