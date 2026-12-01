import "server-only";
// Acceso a Supabase del reparto y del panel de empresa. TODAS las consultas filtran por business_id:
// una empresa nunca ve ni toca datos de otra aunque manipule identificadores.
import { rest } from "@/lib/db";
import { accessSecret, signAccess } from "./access";
import type { Delivery, DeliveryStatus, Driver, NewDelivery } from "./model";

const enc = encodeURIComponent;

export interface PanelRow {
  business_id: string;
  modules: string[];
  brand_color: string;
  link_version: number;
}
const DEFAULT_PANEL = (id: string): PanelRow => ({ business_id: id, modules: ["reparto", "stella"], brand_color: "#22d3ee", link_version: 1 });

export async function getPanel(businessId: string): Promise<{ ok: boolean; panel: PanelRow; message?: string }> {
  const r = await rest<PanelRow[]>(`business_panels?select=business_id,modules,brand_color,link_version&business_id=eq.${enc(businessId)}&limit=1`);
  if (!r.ok) return { ok: false, panel: DEFAULT_PANEL(businessId), message: r.message ?? r.reason };
  return { ok: true, panel: r.data[0] ?? DEFAULT_PANEL(businessId) };
}

export async function savePanel(businessId: string, patch: Partial<Omit<PanelRow, "business_id">>) {
  return rest<PanelRow[]>("business_panels?on_conflict=business_id", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=representation",
    body: JSON.stringify({ business_id: businessId, ...patch, updated_at: new Date().toISOString() }),
  });
}

export async function panelUrl(origin: string, businessId: string, version: number): Promise<string | null> {
  const secret = accessSecret();
  return secret ? `${origin}/panel/${await signAccess(secret, { k: "panel", b: businessId, v: version })}` : null;
}
export async function driverUrl(origin: string, businessId: string, driverId: string): Promise<string | null> {
  const secret = accessSecret();
  return secret ? `${origin}/reparto/${await signAccess(secret, { k: "driver", b: businessId, d: driverId })}` : null;
}
export async function trackUrl(origin: string, businessId: string, deliveryId: string): Promise<string | null> {
  const secret = accessSecret();
  return secret ? `${origin}/seguimiento/${await signAccess(secret, { k: "track", b: businessId, d: deliveryId })}` : null;
}

// ── Repartidores ──────────────────────────────────────────────────
const DRIVER_COLS = "id,name,phone,active,sharing,last_lat,last_lng,last_accuracy,last_speed,last_at";

export const listDrivers = (b: string) => rest<Driver[]>(`fleet_drivers?select=${DRIVER_COLS}&business_id=eq.${enc(b)}&order=created_at.asc&limit=200`);

export async function getDriver(b: string, id: string): Promise<Driver | null> {
  const r = await rest<Driver[]>(`fleet_drivers?select=${DRIVER_COLS}&business_id=eq.${enc(b)}&id=eq.${enc(id)}&limit=1`);
  return r.ok ? (r.data[0] ?? null) : null;
}

export const createDriver = (b: string, d: { name: string; phone: string | null }) =>
  rest<Driver[]>("fleet_drivers", { method: "POST", prefer: "return=representation", body: JSON.stringify({ business_id: b, ...d }) });

export const updateDriver = (b: string, id: string, patch: Partial<Pick<Driver, "active" | "sharing" | "name" | "phone">>) =>
  rest<Driver[]>(`fleet_drivers?business_id=eq.${enc(b)}&id=eq.${enc(id)}`, { method: "PATCH", prefer: "return=representation", body: JSON.stringify(patch) });

export const deleteDriver = (b: string, id: string) => rest(`fleet_drivers?business_id=eq.${enc(b)}&id=eq.${enc(id)}`, { method: "DELETE" });

export const savePosition = (b: string, id: string, p: { lat: number; lng: number; accuracy: number | null; speed: number | null }) =>
  rest(`fleet_drivers?business_id=eq.${enc(b)}&id=eq.${enc(id)}&active=is.true`, {
    method: "PATCH",
    body: JSON.stringify({ last_lat: p.lat, last_lng: p.lng, last_accuracy: p.accuracy, last_speed: p.speed, last_at: new Date().toISOString(), sharing: true }),
  });

// ── Pedidos ───────────────────────────────────────────────────────
const DELIVERY_COLS = "id,created_at,updated_at,customer_name,customer_phone,address,notes,status,driver_id,dest_lat,dest_lng,picked_at,delivered_at";

/** Pedidos abiertos + los cerrados de las últimas 36 h. */
export function listDeliveries(b: string) {
  const since = new Date(Date.now() - 36 * 3600_000).toISOString();
  return rest<Delivery[]>(`fleet_deliveries?select=${DELIVERY_COLS}&business_id=eq.${enc(b)}&or=(status.in.(pendiente,asignado,en_camino),updated_at.gte.${enc(since)})&order=created_at.desc&limit=300`);
}

export const listDriverDeliveries = (b: string, driverId: string) =>
  rest<Delivery[]>(`fleet_deliveries?select=${DELIVERY_COLS}&business_id=eq.${enc(b)}&driver_id=eq.${enc(driverId)}&status=in.(asignado,en_camino)&order=created_at.asc&limit=50`);

export async function getDelivery(b: string, id: string): Promise<Delivery | null> {
  const r = await rest<Delivery[]>(`fleet_deliveries?select=${DELIVERY_COLS}&business_id=eq.${enc(b)}&id=eq.${enc(id)}&limit=1`);
  return r.ok ? (r.data[0] ?? null) : null;
}

export async function createDelivery(b: string, d: NewDelivery & { dest_lat?: number | null; dest_lng?: number | null }) {
  return rest<Delivery[]>("fleet_deliveries", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({ business_id: b, ...d, status: d.driver_id ? "asignado" : "pendiente" }),
  });
}

export function updateDelivery(b: string, id: string, patch: { status?: DeliveryStatus; driver_id?: string | null }) {
  const extra: Record<string, unknown> = {};
  if (patch.status === "en_camino") extra.picked_at = new Date().toISOString();
  if (patch.status === "entregado") extra.delivered_at = new Date().toISOString();
  return rest<Delivery[]>(`fleet_deliveries?business_id=eq.${enc(b)}&id=eq.${enc(id)}`, {
    method: "PATCH",
    prefer: "return=representation",
    body: JSON.stringify({ ...patch, ...extra, updated_at: new Date().toISOString() }),
  });
}

// ── Geocodificación de la dirección (opcional) ────────────────────
// Usa Nominatim (OpenStreetMap, gratuito). Solo se envía la DIRECCIÓN, nunca el nombre ni el teléfono.
// Se puede apagar con REPARTO_GEOCODING=off. Si falla, el pedido se crea igual (sin punto en el mapa).
export async function geocode(address: string, hint: string): Promise<{ lat: number; lng: number } | null> {
  if (process.env.REPARTO_GEOCODING?.trim().toLowerCase() === "off") return null;
  try {
    const q = `${address}${hint && !address.toLowerCase().includes(hint.toLowerCase()) ? `, ${hint}` : ""}`;
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=es&q=${enc(q)}`, {
      headers: { "User-Agent": "LOCALIS-AI-reparto/1.0", "Accept-Language": "es" },
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { lat: string; lon: string }[];
    const lat = Number(j[0]?.lat);
    const lng = Number(j[0]?.lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  } catch {
    return null;
  }
}
